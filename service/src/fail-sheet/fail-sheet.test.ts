import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { dynamoDB, type HttpEvent } from './fail-sheet-utils.js';
import { handler as createFailSheet } from './create-fail-sheet.handler.js';
import { handler as getFailSheet } from './get-fail-sheet.handler.js';
import { handler as listFailSheets } from './list-fail-sheets.handler.js';
import { handler as updateFailSheet } from './update-fail-sheet.handler.js';

const payload = {
  teamId: 'team-1',
  seasonId: 'season-1',
  title: 'Drive motor stopped',
  occurredAt: '2026-11-24T18:00:00.000Z',
  subsystemIds: ['drive', 'intake'],
  observed: 'Left drive motor stopped during a turn.',
  impact: 'stopped',
  status: 'temporary_fix',
};

function database(t: TestContext) {
  const previousTableName = process.env.TABLE_NAME;
  process.env.TABLE_NAME = 'synthetic-fmea';
  t.after(() => {
    if (previousTableName === undefined) delete process.env.TABLE_NAME;
    else process.env.TABLE_NAME = previousTableName;
  });
  const rows = new Map<string, Record<string, any>>();
  const key = (item: Record<string, any>) => `${item.pk.S}|${item.sk.S}`;
  const team = {
    pk: { S: 'TEAM#team-1' },
    sk: { S: 'METADATA' },
    program: { S: 'ftc' },
  };
  const season = {
    pk: { S: 'SEASON#season-1' },
    sk: { S: 'METADATA' },
    program: { S: 'ftc' },
  };
  const subsystem = {
    pk: { S: 'TEAM#team-1' },
    sk: { S: 'SUBSYSTEM#drive' },
    seasonId: { S: 'season-1' },
    name: { S: 'Drivetrain' },
  };
  const secondSubsystem = {
    pk: { S: 'TEAM#team-1' },
    sk: { S: 'SUBSYSTEM#intake' },
    seasonId: { S: 'season-1' },
    name: { S: 'Intake' },
  };
  for (const item of [team, season, subsystem, secondSubsystem]) rows.set(key(item), item);

  t.mock.method(dynamoDB, 'send', async (command: any) => {
    const input = command.input;
    switch (command.constructor.name) {
      case 'GetItemCommand':
        return { Item: structuredClone(rows.get(key(input.Key))) };
      case 'PutItemCommand':
        rows.set(key(input.Item), structuredClone(input.Item));
        return {};
      case 'QueryCommand':
        if (input.IndexName === 'GSI2') {
          return {
            Items: [...rows.values()].filter(item =>
              item.gsi2pk?.S === input.ExpressionAttributeValues[':partition'].S &&
              item.gsi2sk?.S === input.ExpressionAttributeValues[':metadata'].S,
            ),
          };
        }
        return {
          Items: [...rows.values()].filter(item =>
            item.pk.S === input.ExpressionAttributeValues[':team'].S &&
            item.sk.S.startsWith(input.ExpressionAttributeValues[':failPrefix'].S),
          ),
        };
      case 'UpdateItemCommand': {
        const existing = rows.get(key(input.Key));
        if (!existing) throw new Error('Expected to update a stored fail sheet.');
        const item = structuredClone(existing);
        const names = input.ExpressionAttributeNames as Record<string, string>;
        for (const name of Object.values(names)) {
          const value = input.ExpressionAttributeValues[`:${name}`];
          if (value) item[name] = structuredClone(value);
        }
        rows.set(key(item), item);
        return { Attributes: item };
      }
      default:
        throw new Error(`Unexpected database command ${command.constructor.name}`);
    }
  });
  return rows;
}

const createRequest = (body: Record<string, unknown> = payload): HttpEvent => ({
  body: JSON.stringify(body),
  requestContext: {
    authorizer: {
      lambda: {
        googleSub: 'verified-sub',
        email: 'tester@example.org',
        name: 'Test Engineer',
      },
    },
  },
});

test('creates a separate fail sheet and lists it for the matching team and season', async (t) => {
  const rows = database(t);

  const created = await createFailSheet(createRequest({
    ...payload,
    conditions: 'During a fast turn.',
    troubleshooting: 'Reseated the connector.',
  }));
  assert.equal(created.statusCode, 201);
  const saved = JSON.parse(created.body);
  assert.equal(saved.subsystemName, undefined);
  assert.deepEqual(saved.subsystemIds, ['drive', 'intake']);
  assert.deepEqual(saved.subsystemNames, ['Drivetrain', 'Intake']);
  assert.equal(saved.reportedBy, 'Test Engineer');
  assert.equal(saved.conditions, 'During a fast turn.');
  assert.equal(rows.get(`TEAM#team-1|FAIL#${payload.occurredAt}#${saved.id}`)?.recordType.S, 'FAIL_SHEET');
  assert.equal([...rows.values()].some(item => item.pk.S === 'SUBSYSTEM#drive'), false);

  const listed = await listFailSheets({
    pathParameters: { teamId: 'team-1', seasonId: 'season-1' },
  });
  assert.equal(listed.statusCode, 200);
  assert.deepEqual(JSON.parse(listed.body).map((entry: { id: string }) => entry.id), [saved.id]);

  const detail = await getFailSheet({ pathParameters: { failSheetId: saved.id } });
  assert.equal(detail.statusCode, 200);
  assert.equal(JSON.parse(detail.body).id, saved.id);

  const updated = await updateFailSheet({
    pathParameters: { failSheetId: saved.id },
    body: JSON.stringify({
      ...payload,
      teamId: undefined,
      seasonId: undefined,
      occurredAt: undefined,
      title: 'Drive motor repaired',
      subsystemIds: ['drive', 'intake'],
      status: 'resolved',
    }),
  });
  assert.equal(updated.statusCode, 200);
  assert.equal(JSON.parse(updated.body).title, 'Drive motor repaired');
  assert.equal(JSON.parse(updated.body).status, 'resolved');
  assert.equal(JSON.parse(updated.body).reportedBy, 'Test Engineer');
});

test('rejects incomplete reports and unknown subsystems', async (t) => {
  database(t);

  const invalid = await createFailSheet(createRequest({ ...payload, observed: '' }));
  assert.equal(invalid.statusCode, 400);

  const wrongSubsystem = await createFailSheet(createRequest({
    ...payload,
    subsystemIds: ['drive', 'missing'],
  }));
  assert.equal(wrongSubsystem.statusCode, 400);
});
