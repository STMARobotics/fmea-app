import {
  GetItemCommand,
  PutItemCommand,
  type AttributeValue,
} from '@aws-sdk/client-dynamodb';
import {
  createFailSheetId,
  dynamoDB,
  getTableName,
  isCreateFailSheetRequest,
  jsonResponse,
  parseRequestBody,
  readFailSheet,
  type HttpEvent,
} from './fail-sheet-utils.js';

const optionalText = (value: string | undefined): AttributeValue | undefined => {
  const normalized = value?.trim();
  return normalized ? { S: normalized } : undefined;
};

export const handler = async (event: HttpEvent) => {
  const request = parseRequestBody(event.body);
  if (!request || !isCreateFailSheetRequest(request)) {
    return jsonResponse(400, { message: 'Provide a title, occurrence time, observed problem, impact, and valid team and season.' });
  }

  const auth = event.requestContext?.authorizer;
  const googleSub = auth?.lambda?.googleSub ?? auth?.googleSub ?? auth?.principalId;
  if (!googleSub || googleSub.length > 256) {
    return jsonResponse(401, { message: 'Verified submission identity is required.' });
  }

  const teamId = request.teamId.trim();
  const seasonId = request.seasonId.trim();
  const subsystemId = request.subsystemId?.trim();
  const occurredAt = new Date(request.occurredAt).toISOString();
  const now = new Date().toISOString();

  try {
    const tableName = getTableName();
    const [teamResult, seasonResult] = await Promise.all([
      dynamoDB.send(new GetItemCommand({
        TableName: tableName,
        Key: { pk: { S: `TEAM#${teamId}` }, sk: { S: 'METADATA' } },
        ConsistentRead: true,
      })),
      dynamoDB.send(new GetItemCommand({
        TableName: tableName,
        Key: { pk: { S: `SEASON#${seasonId}` }, sk: { S: 'METADATA' } },
        ConsistentRead: true,
      })),
    ]);
    if (!teamResult.Item || !seasonResult.Item) {
      return jsonResponse(404, { message: 'Team or season not found.' });
    }
    if (
      !teamResult.Item.program?.S ||
      teamResult.Item.program.S !== seasonResult.Item.program?.S
    ) {
      return jsonResponse(400, { message: 'The selected season does not belong to this team program.' });
    }

    let subsystemName: string | undefined;
    if (subsystemId) {
      const subsystemResult = await dynamoDB.send(new GetItemCommand({
        TableName: tableName,
        Key: {
          pk: { S: `TEAM#${teamId}` },
          sk: { S: `SUBSYSTEM#${subsystemId}` },
        },
        ConsistentRead: true,
      }));
      if (!subsystemResult.Item || subsystemResult.Item.seasonId?.S !== seasonId) {
        return jsonResponse(400, { message: 'Select a subsystem from the chosen team and season.' });
      }
      subsystemName = subsystemResult.Item.name?.S;
      if (!subsystemName) {
        throw new Error('DynamoDB returned a subsystem without a name.');
      }
    }

    const id = createFailSheetId();
    const item: Record<string, AttributeValue> = {
      pk: { S: `TEAM#${teamId}` },
      sk: { S: `FAIL#${occurredAt}#${id}` },
      gsi2pk: { S: `FAIL#${id}` },
      gsi2sk: { S: 'METADATA' },
      recordType: { S: 'FAIL_SHEET' },
      teamId: { S: teamId },
      seasonId: { S: seasonId },
      title: { S: request.title.trim() },
      occurredAt: { S: occurredAt },
      observed: { S: request.observed.trim() },
      impact: { S: request.impact },
      status: { S: request.status },
      reportedBy: { S: auth?.lambda?.name?.trim() || auth?.lambda?.email || 'Workspace member' },
      reportedByEmail: { S: auth?.lambda?.email ?? '' },
      createdBySubject: { S: googleSub },
      createdAt: { S: now },
      lastUpdatedAt: { S: now },
    };
    if (subsystemId) item.subsystemId = { S: subsystemId };
    if (subsystemName) item.subsystemName = { S: subsystemName };

    const optionalFields = {
      otherArea: optionalText(request.otherArea),
      context: optionalText(request.context),
      expected: optionalText(request.expected),
      conditions: optionalText(request.conditions),
      troubleshooting: optionalText(request.troubleshooting),
      suspectedCause: optionalText(request.suspectedCause),
      actionsTaken: optionalText(request.actionsTaken),
    };
    for (const [field, value] of Object.entries(optionalFields)) {
      if (value) item[field] = value;
    }

    await dynamoDB.send(new PutItemCommand({
      TableName: tableName,
      Item: item,
      ConditionExpression: 'attribute_not_exists(pk) AND attribute_not_exists(sk)',
    }));
    return jsonResponse(201, readFailSheet(item));
  } catch (error) {
    console.error('Failed to create fail sheet.', error);
    return jsonResponse(500, { message: 'Unable to save fail sheet.' });
  }
};
