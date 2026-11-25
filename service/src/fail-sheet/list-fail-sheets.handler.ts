import {
  QueryCommand,
  type AttributeValue,
} from '@aws-sdk/client-dynamodb';
import {
  dynamoDB,
  getPathParameter,
  getTableName,
  jsonResponse,
  readFailSheet,
  type HttpEvent,
} from './fail-sheet-utils.js';

export const handler = async (event: HttpEvent) => {
  const teamId = getPathParameter(event, 'teamId');
  const seasonId = getPathParameter(event, 'seasonId');
  if (!teamId || !seasonId) {
    return jsonResponse(400, { message: 'A team ID and season ID are required.' });
  }

  try {
    const items: Record<string, AttributeValue>[] = [];
    let startKey: Record<string, AttributeValue> | undefined;
    do {
      const result = await dynamoDB.send(new QueryCommand({
        TableName: getTableName(),
        KeyConditionExpression: 'pk = :team AND begins_with(sk, :failPrefix)',
        ExpressionAttributeValues: {
          ':team': { S: `TEAM#${teamId}` },
          ':failPrefix': { S: 'FAIL#' },
        },
        ConsistentRead: true,
        ScanIndexForward: false,
        ExclusiveStartKey: startKey,
      }));
      items.push(...(result.Items ?? []).filter(item =>
        item.seasonId?.S === seasonId && item.recordType?.S === 'FAIL_SHEET',
      ));
      startKey = result.LastEvaluatedKey;
    } while (startKey);

    return jsonResponse(200, items.map(readFailSheet));
  } catch (error) {
    console.error('Failed to load fail sheets.', error);
    return jsonResponse(500, { message: 'Unable to load fail sheets.' });
  }
};
