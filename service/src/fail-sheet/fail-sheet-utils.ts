import { randomUUID } from 'node:crypto';
import {
  DynamoDBClient,
  GetItemCommand,
  QueryCommand,
  type AttributeValue,
} from '@aws-sdk/client-dynamodb';

export const dynamoDB = new DynamoDBClient({});

export type FailSheetImpact = 'stopped' | 'degraded' | 'no_robot_impact';
export type FailSheetStatus = 'unresolved' | 'temporary_fix' | 'resolved';

export type HttpEvent = {
  body?: string | null;
  pathParameters?: Record<string, string | undefined> | null;
  requestContext?: {
    authorizer?: {
      principalId?: string;
      googleSub?: string;
      lambda?: {
        googleSub?: string;
        email?: string;
        name?: string;
      };
    };
  };
};

export type CreateFailSheetRequest = {
  teamId: string;
  seasonId: string;
  title: string;
  occurredAt: string;
  subsystemIds?: string[];
  subsystemId?: string;
  otherArea?: string;
  context?: string;
  observed: string;
  expected?: string;
  conditions?: string;
  impact: FailSheetImpact;
  troubleshooting?: string;
  suspectedCause?: string;
  actionsTaken?: string;
  status: FailSheetStatus;
};

export type UpdateFailSheetRequest = Omit<CreateFailSheetRequest, 'teamId' | 'seasonId' | 'occurredAt'>;

export type FailSheet = CreateFailSheetRequest & {
  id: string;
  subsystemNames?: string[];
  subsystemName?: string;
  reportedBy: string;
  reportedByEmail: string;
  createdAt: string;
  lastUpdatedAt: string;
};

export const jsonResponse = (statusCode: number, body: unknown) => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json',
    'Cache-Control': 'private, no-store',
    Vary: 'Cookie',
    'Access-Control-Allow-Origin': '*',
  },
  body: JSON.stringify(body),
});

export const getTableName = (): string => {
  const tableName = process.env.TABLE_NAME;
  if (!tableName) {
    throw new Error('TABLE_NAME environment variable is not configured.');
  }
  return tableName;
};

export const getPathParameter = (event: HttpEvent, name: string): string | null => {
  const value = event.pathParameters?.[name];
  return value && value.trim().length > 0 ? value : null;
};

export const parseRequestBody = (body?: string | null): Record<string, unknown> | null => {
  try {
    const parsed: unknown = JSON.parse(body ?? '');
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
};

const isText = (value: unknown, maxLength: number): value is string =>
  typeof value === 'string' && value.length <= maxLength;

const isFailSheetContent = (
  request: Record<string, unknown>,
): request is Record<string, unknown> & UpdateFailSheetRequest =>
  isText(request.title, 160) && request.title.trim().length > 0 &&
  (request.subsystemIds === undefined ||
    (Array.isArray(request.subsystemIds) &&
      request.subsystemIds.every(id =>
        typeof id === 'string' && id.trim().length > 0 && id.trim().length <= 256,
      ) &&
      new Set(request.subsystemIds.map(id => id.trim())).size === request.subsystemIds.length)) &&
  (request.subsystemId === undefined ||
    (typeof request.subsystemId === 'string' && request.subsystemId.trim().length > 0)) &&
  isText(request.otherArea ?? '', 160) &&
  isText(request.context ?? '', 1000) &&
  isText(request.observed, 4000) && request.observed.trim().length > 0 &&
  isText(request.expected ?? '', 4000) &&
  isText(request.conditions ?? '', 2000) &&
  (request.impact === 'stopped' || request.impact === 'degraded' || request.impact === 'no_robot_impact') &&
  isText(request.troubleshooting ?? '', 4000) &&
  isText(request.suspectedCause ?? '', 2000) &&
  isText(request.actionsTaken ?? '', 4000) &&
  (request.status === 'unresolved' || request.status === 'temporary_fix' || request.status === 'resolved');

export const isCreateFailSheetRequest = (
  request: Record<string, unknown>,
): request is Record<string, unknown> & CreateFailSheetRequest =>
  isFailSheetContent(request) &&
  typeof request.teamId === 'string' && request.teamId.trim().length > 0 &&
  typeof request.seasonId === 'string' && request.seasonId.trim().length > 0 &&
  typeof request.occurredAt === 'string' && Number.isFinite(Date.parse(request.occurredAt));

export const isUpdateFailSheetRequest = (
  request: Record<string, unknown>,
): request is Record<string, unknown> & UpdateFailSheetRequest =>
  isFailSheetContent(request);

const requiredString = (item: Record<string, AttributeValue>, key: string): string => {
  const value = item[key]?.S;
  if (value === undefined) {
    throw new Error(`DynamoDB returned a fail sheet without ${key}.`);
  }
  return value;
};

export const readFailSheet = (item: Record<string, AttributeValue>): FailSheet => {
  const partitionKey = requiredString(item, 'pk');
  const sortKey = requiredString(item, 'sk');
  const id = sortKey.split('#').at(-1);
  const impact = requiredString(item, 'impact');
  const status = requiredString(item, 'status');
  if (
    !partitionKey.startsWith('TEAM#') || !sortKey.startsWith('FAIL#') || !id ||
    (impact !== 'stopped' && impact !== 'degraded' && impact !== 'no_robot_impact') ||
    (status !== 'unresolved' && status !== 'temporary_fix' && status !== 'resolved')
  ) {
    throw new Error('DynamoDB returned a malformed fail sheet.');
  }

  const subsystemName = item.subsystemName?.S;
  const subsystemIds = item.subsystemIds?.L?.map(value => {
    if (!value.S) throw new Error('DynamoDB returned a fail sheet with a malformed subsystem ID.');
    return value.S;
  }) ?? (item.subsystemId?.S ? [item.subsystemId.S] : []);
  const subsystemNames = item.subsystemNames?.L?.map(value => {
    if (!value.S) throw new Error('DynamoDB returned a fail sheet with a malformed subsystem name.');
    return value.S;
  }) ?? (subsystemName ? [subsystemName] : []);
  return {
    id,
    teamId: requiredString(item, 'teamId'),
    seasonId: requiredString(item, 'seasonId'),
    title: requiredString(item, 'title'),
    occurredAt: requiredString(item, 'occurredAt'),
    ...(subsystemIds.length ? { subsystemIds } : {}),
    ...(subsystemNames.length ? { subsystemNames } : {}),
    ...(subsystemIds.length === 1 ? { subsystemId: subsystemIds[0] } : {}),
    ...(subsystemNames.length === 1 ? { subsystemName: subsystemNames[0] } : {}),
    ...(item.otherArea?.S ? { otherArea: item.otherArea.S } : {}),
    ...(item.context?.S ? { context: item.context.S } : {}),
    observed: requiredString(item, 'observed'),
    ...(item.expected?.S ? { expected: item.expected.S } : {}),
    ...(item.conditions?.S ? { conditions: item.conditions.S } : {}),
    impact,
    ...(item.troubleshooting?.S ? { troubleshooting: item.troubleshooting.S } : {}),
    ...(item.suspectedCause?.S ? { suspectedCause: item.suspectedCause.S } : {}),
    ...(item.actionsTaken?.S ? { actionsTaken: item.actionsTaken.S } : {}),
    status,
    reportedBy: requiredString(item, 'reportedBy'),
    reportedByEmail: requiredString(item, 'reportedByEmail'),
    createdAt: requiredString(item, 'createdAt'),
    lastUpdatedAt: requiredString(item, 'lastUpdatedAt'),
  };
};

export const requestedSubsystemIds = (
  request: CreateFailSheetRequest | UpdateFailSheetRequest,
): string[] => (request.subsystemIds ?? (request.subsystemId ? [request.subsystemId] : []))
  .map(id => id.trim());

export const resolveSubsystemNames = async (
  teamId: string,
  seasonId: string,
  subsystemIds: string[],
): Promise<string[] | null> => {
  const tableName = getTableName();
  const results = await Promise.all(subsystemIds.map(subsystemId => dynamoDB.send(new GetItemCommand({
    TableName: tableName,
    Key: {
      pk: { S: `TEAM#${teamId}` },
      sk: { S: `SUBSYSTEM#${subsystemId}` },
    },
    ConsistentRead: true,
  }))));
  const names: string[] = [];
  for (const result of results) {
    if (!result.Item || result.Item.seasonId?.S !== seasonId) return null;
    const name = result.Item.name?.S;
    if (!name) throw new Error('DynamoDB returned a subsystem without a name.');
    names.push(name);
  }
  return names;
};

export const createFailSheetId = (): string => randomUUID();

export const findFailSheetById = async (
  id: string,
): Promise<Record<string, AttributeValue> | undefined> => {
  const result = await dynamoDB.send(new QueryCommand({
    TableName: getTableName(),
    IndexName: 'GSI2',
    KeyConditionExpression: 'gsi2pk = :partition AND gsi2sk = :metadata',
    ExpressionAttributeValues: {
      ':partition': { S: `FAIL#${id}` },
      ':metadata': { S: 'METADATA' },
    },
    Limit: 1,
  }));
  return result.Items?.[0];
};
