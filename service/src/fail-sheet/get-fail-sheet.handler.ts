import {
  findFailSheetById,
  getPathParameter,
  jsonResponse,
  readFailSheet,
  type HttpEvent,
} from './fail-sheet-utils.js';

export const handler = async (event: HttpEvent) => {
  const id = getPathParameter(event, 'failSheetId');
  if (!id) return jsonResponse(400, { message: 'A fail-sheet ID is required.' });

  try {
    const item = await findFailSheetById(id);
    if (!item || item.recordType?.S !== 'FAIL_SHEET') {
      return jsonResponse(404, { message: 'Fail sheet not found.' });
    }
    return jsonResponse(200, readFailSheet(item));
  } catch (error) {
    console.error('Failed to load fail sheet.', error);
    return jsonResponse(500, { message: 'Unable to load fail sheet.' });
  }
};
