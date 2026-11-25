import {
  ConditionalCheckFailedException,
  GetItemCommand,
  UpdateItemCommand,
  type AttributeValue,
} from '@aws-sdk/client-dynamodb';
import {
  dynamoDB,
  findFailSheetById,
  getPathParameter,
  getTableName,
  isUpdateFailSheetRequest,
  jsonResponse,
  parseRequestBody,
  readFailSheet,
  type HttpEvent,
} from './fail-sheet-utils.js';

export const handler = async (event: HttpEvent) => {
  const id = getPathParameter(event, 'failSheetId');
  if (!id) return jsonResponse(400, { message: 'A fail-sheet ID is required.' });

  const request = parseRequestBody(event.body);
  if (!request || !isUpdateFailSheetRequest(request)) {
    return jsonResponse(400, { message: 'Provide a title, observed problem, impact, status, and valid optional details.' });
  }

  try {
    const existing = await findFailSheetById(id);
    if (!existing || existing.recordType?.S !== 'FAIL_SHEET') {
      return jsonResponse(404, { message: 'Fail sheet not found.' });
    }

    const teamId = existing.teamId?.S;
    const seasonId = existing.seasonId?.S;
    const subsystemId = request.subsystemId?.trim();
    if (!teamId || !seasonId || !existing.pk || !existing.sk) {
      throw new Error('DynamoDB returned a malformed fail sheet.');
    }

    let subsystemName = '';
    if (subsystemId) {
      const subsystemResult = await dynamoDB.send(new GetItemCommand({
        TableName: getTableName(),
        Key: {
          pk: { S: `TEAM#${teamId}` },
          sk: { S: `SUBSYSTEM#${subsystemId}` },
        },
        ConsistentRead: true,
      }));
      if (!subsystemResult.Item || subsystemResult.Item.seasonId?.S !== seasonId) {
        return jsonResponse(400, { message: 'Select a subsystem from the fail sheet’s team and season.' });
      }
      subsystemName = subsystemResult.Item.name?.S ?? '';
      if (!subsystemName) {
        throw new Error('DynamoDB returned a subsystem without a name.');
      }
    }

    const now = new Date().toISOString();
    const values: Record<string, AttributeValue> = {
      title: { S: request.title.trim() },
      subsystemId: { S: subsystemId ?? '' },
      subsystemName: { S: subsystemName },
      otherArea: { S: request.otherArea?.trim() ?? '' },
      context: { S: request.context?.trim() ?? '' },
      observed: { S: request.observed.trim() },
      expected: { S: request.expected?.trim() ?? '' },
      conditions: { S: request.conditions?.trim() ?? '' },
      impact: { S: request.impact },
      troubleshooting: { S: request.troubleshooting?.trim() ?? '' },
      suspectedCause: { S: request.suspectedCause?.trim() ?? '' },
      actionsTaken: { S: request.actionsTaken?.trim() ?? '' },
      status: { S: request.status },
      lastUpdatedAt: { S: now },
    };
    const names = Object.fromEntries(Object.keys(values).map(name => [`#${name}`, name]));
    const expressionValues = Object.fromEntries(
      Object.entries(values).map(([name, value]) => [`:${name}`, value]),
    );
    const setExpression = Object.keys(values).map(name => `#${name} = :${name}`).join(', ');

    const result = await dynamoDB.send(new UpdateItemCommand({
      TableName: getTableName(),
      Key: { pk: existing.pk, sk: existing.sk },
      UpdateExpression: `SET ${setExpression}`,
      ConditionExpression: 'attribute_exists(pk) AND recordType = :recordType',
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: {
        ...expressionValues,
        ':recordType': { S: 'FAIL_SHEET' },
      },
      ReturnValues: 'ALL_NEW',
    }));
    if (!result.Attributes) {
      throw new Error('DynamoDB did not return the updated fail sheet.');
    }
    return jsonResponse(200, readFailSheet(result.Attributes));
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException) {
      return jsonResponse(404, { message: 'Fail sheet not found.' });
    }
    console.error('Failed to update fail sheet.', error);
    return jsonResponse(500, { message: 'Unable to update fail sheet.' });
  }
};
