/**
 * Generate validated construction schedules and Gantt charts from WBS sheets.
 *
 * Expected WBS columns:
 *   A: Activity ID (letters or numbers are supported)
 *   B: Activity Description
 *   C: Predecessor (dash/blank for none, comma-separated IDs for multiple)
 *   D: Duration
 *   E: Planned Cost
 *
 * Scheduling output:
 *   A-D: copied WBS details
 *   E: Early Start
 *   F: Early Finish
 *   G: Late Start
 *   H: Late Finish
 *   I onward: Gantt timeline
 *
 * PERT output:
 *   One activity-on-node diagram tab per WBS, grouped left-to-right by dependency level.
 */
const SCHED_TITLE_ROW = 1;
const SCHED_HEADER_ROW = 2;
const SCHED_TIMELINE_LABEL_ROW = 1;
const SCHED_TIMELINE_TENS_ROW = 2;
const SCHED_TIMELINE_DAYS_ROW = 3;
const SCHED_FIRST_DATA_ROW = 4;
const GANTT_FIRST_COLUMN = 9;
const GANTT_CELL_SIZE_PX = 20;
const PERT_NODE_ROW_SPACING = 7;
const PERT_ADAPTIVE_DENSE_LEVEL_STEP = 2;
const PERT_DENSE_LEVEL_ACTIVITY_BUCKET_SIZE = 4;
const PERT_DENSE_LEVEL_DEPENDENCY_BUCKET_SIZE = 3;
const PERT_MIN_TERMINAL_ROW_SPACING = 8;
// Keep adjacent dependency levels close while retaining enough clear grid
// columns for a continuous border-based connector between three-column nodes.
const PERT_NODE_COLUMN_SPACING = 6;
const PERT_NODE_HEIGHT = 3;
const PERT_NODE_WIDTH = 3;
const PERT_ARROW_COLOR = '#000000';
const PERT_CRITICAL_ARROW_COLOR = '#000000';
const PERT_ARROW_FONT_SIZE = 12;
const PERT_ARROW_START_PADDING = 2;
const PERT_ARROW_END_PADDING = 2;
const PERT_FIRST_NODE_ROW = 4;
const PERT_FIRST_NODE_COLUMN = 1;
const PERT_ARROW_IMAGE_ALT_TEXT = 'Generated PERT dependency arrow';
const PERT_ARROW_IMAGE_FILE_NAME = 'pert-arrow.png';
const PERT_ARROW_SVG_IMAGE_FILE_NAME = 'pert-arrow.svg';
const PERT_CELL_WIDTH_PX = 80;
const PERT_CELL_HEIGHT_PX = 28;
const PERT_ARROW_IMAGE_PADDING_PX = 14;
// Arrows meet the node borders, matching conventional PERT diagrams: one
// continuous connector leaves the predecessor and its arrowhead lands on the
// successor. When Sheets cannot display an over-grid image, the connector is
// drawn with cell borders rather than separated diagonal text characters.
const PERT_ARROW_IMAGE_NODE_GAP_PX = 0;
const PERT_ARROW_IMAGE_TARGET_GAP_PX = 0;
const PERT_ORTHOGONAL_ROUTE_ROW_CLEARANCE_PX = 18;
const PERT_ORTHOGONAL_ROUTE_ROW_STEP_PX = PERT_CELL_HEIGHT_PX;
const PERT_MAX_ORTHOGONAL_ROUTE_ROW_ATTEMPTS = 12;
const PERT_ARROW_BOX_CLEARANCE_PX = 8;
const PERT_ARROW_ROUTE_PROXIMITY_SAMPLE_STEP_PX = 24;
const PERT_ARROW_ROUTE_NODE_PROXIMITY_WEIGHT = 0.15;
const PERT_ARROW_ROUTE_BEND_PENALTY_PX = 90;
const PERT_ARROW_ROUTE_CROSSING_PENALTY_PX = 600;
const PERT_MAX_ARROW_BOX_AVOIDANCE_PASSES = 12;
const PERT_MAX_ARROW_CROSSING_AVOIDANCE_PASSES = 12;
const PERT_LONG_SPAN_SOURCE_DROP_ROWS = PERT_NODE_HEIGHT + 1;
const PERT_MAX_ARROW_IMAGE_PIXELS = 2500000;
const PERT_MAX_ARROW_IMAGE_BYTES = 12000000;
const PERT_MAX_LEVELS_PER_ROW_BAND = 120;
const PERT_ROW_BAND_SPACING = 4;
const PERT_MIN_CONNECTED_NODE_ROW_DELTA = 3;
const PERT_ADAPTIVE_ROW_NUDGE = 1;
const PERT_MAX_ADAPTIVE_ROW_NUDGES_PER_NODE = 2;
const PERT_LAYOUT_ORDERING_SWEEPS = 4;
const PERT_LAYOUT_ROW_ALIGNMENT_SWEEPS = 3;
const PERT_LAYOUT_SOURCE_ORDER_TIE_WEIGHT = 0.0001;
const PERT_MAX_DIRECT_ARROW_RENDER_CELLS = 200000;
const PERT_MAX_IMAGE_ARROW_COUNT = 200;
const PERT_IMAGE_ARROW_MAX_NODE_COUNT = 250;
const PERT_USE_IMAGE_ARROWS = true;
// A single SVG overlay is not consistently rendered by Google Sheets. Render
// each connector as a PNG instead so every dependency has its own visible
// arrow and a failed image cannot hide the rest of the network.
const PERT_USE_COMPOSITE_DRAWN_ARROW_IMAGE = false;
const PERT_ARROW_IMAGE_STROKE_WIDTH = 1;
// Use a long, narrow filled head so a diagonal dependency reads as a clean
// drafting-style arrow (a thin shaft terminating in a small triangle), rather
// than as a wide chevron.
const PERT_ARROW_IMAGE_HEAD_LENGTH = 12;
const PERT_ARROW_IMAGE_HEAD_HALF_WIDTH = 3;
const PERT_ARROW_GRID_CONNECTOR_GLYPHS = new Set(['━', '┃', '┼']);
// When Sheets cannot insert an over-grid PNG, use cell borders for the line
// segments. Unlike small box-drawing characters, borders span the entire cell
// and therefore remain continuous at every zoom level. Arrowhead cells are
// still rendered as glyphs by the fallback renderer below.
const PERT_USE_BORDER_ARROW_CONNECTORS = true;
const PERT_ARROW_MARKER_SIZE = 18;
const PERT_WEB_ARROW_STROKE_WIDTH = 1;
const DEFAULT_WBS_SHEET_NAME = 'WBS';
const DEFAULT_SCHED_SHEET_NAME = 'Scheduling';
const DEFAULT_PERT_SHEET_NAME = 'PERT Diagram';
const PERT_START_MILESTONE_ID = 'START';
const PERT_FINISH_MILESTONE_ID = 'FINISH';
const WBS_SHEET_NAME_PATTERN = /(^|\b)WBS($|\b)/i;
const WBS_SHEET_NAME_REPLACEMENT_PATTERN = /WBS/ig;
const SCHEDULING_SHEET_ID_PROPERTY_PREFIX = 'schedulingSheetIdForWbs_';
const PERT_SHEET_ID_PROPERTY_PREFIX = 'pertSheetIdForWbs_';
const MAX_SHEET_NAME_LENGTH = 100;
const SCHEDULE_GENERATION_LOCK_TIMEOUT_MS = 25000;
const SCHEDULE_GENERATION_BUSY_MESSAGE = 'Schedule generation is already running. Please wait a moment, then try again.';
const PARALLEL_SCHEDULE_TRIGGER_HANDLER = 'runQueuedWbsScheduleGeneration_';
const PARALLEL_SCHEDULE_QUEUE_PROPERTY_PREFIX = 'parallelScheduleWbsQueue_';
const PARALLEL_SCHEDULE_SPREADSHEET_ID_PROPERTY = 'parallelScheduleSpreadsheetId';
const PARALLEL_SCHEDULE_BATCH_TIME_LIMIT_MS = 4 * 60 * 1000;
const PARALLEL_SCHEDULE_MAX_WBS_PER_RUN = 3;
const PARALLEL_SCHEDULE_TRIGGER_DELAY_MS = 1000;

function generateSchedule() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (!queueParallelScheduleGenerationForSpreadsheet_(ss)) {
    throw new Error(`Missing WBS sheet. Create a sheet with "WBS" in the tab name.`);
  }
}

function generateScheduleSequential() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (!generateScheduleForSpreadsheet_(ss)) {
    throw new Error(`Missing WBS sheet. Create a sheet with "WBS" in the tab name.`);
  }
}

function autoGenerateSchedule(e) {
  const ss = e && e.source ? e.source : SpreadsheetApp.getActiveSpreadsheet();

  if (shouldAutoGenerateOnlyActiveWbs_(e)) {
    const activeSheet = ss.getActiveSheet();

    if (activeSheet && isWbsSheetName_(activeSheet.getName())) {
      generateScheduleForWbsSheetWithLock_(ss, activeSheet, { skipIfBusy: true });
    }

    return;
  }

  generateScheduleForSpreadsheet_(ss, { skipIfBusy: true });
}

function shouldAutoGenerateOnlyActiveWbs_(e) {
  return e && e.changeType === 'EDIT';
}

function generateScheduleForSpreadsheet_(ss, options) {
  return runWithScheduleGenerationLock_(() => {
    const wbsSheets = getWbsSheets_(ss);

    if (wbsSheets.length === 0) return false;

    wbsSheets.forEach(wbs => generateScheduleForWbsSheet_(ss, wbs));
    return true;
  }, options);
}

function queueParallelScheduleGenerationForSpreadsheet_(ss) {
  const wbsSheets = getWbsSheets_(ss);
  if (wbsSheets.length === 0) return false;

  const properties = PropertiesService.getDocumentProperties();
  properties.setProperty(PARALLEL_SCHEDULE_SPREADSHEET_ID_PROPERTY, ss.getId());
  clearParallelScheduleQueue_();
  deleteParallelScheduleTriggers_();

  wbsSheets.forEach(wbs => {
    properties.setProperty(getParallelScheduleQueuePropertyKey_(wbs.getSheetId()), 'PENDING');
  });

  scheduleNextParallelScheduleTrigger_();
  return true;
}

function runQueuedWbsScheduleGeneration_(e) {
  deleteCurrentParallelScheduleTrigger_(e);

  const startedAt = Date.now();
  let processedCount = 0;

  while (processedCount < PARALLEL_SCHEDULE_MAX_WBS_PER_RUN && Date.now() - startedAt < PARALLEL_SCHEDULE_BATCH_TIME_LIMIT_MS) {
    const claim = claimNextQueuedWbsSchedule_({ skipIfBusy: true });
    if (!claim) break;

    try {
      const ss = SpreadsheetApp.openById(claim.spreadsheetId);
      const wbs = ss.getSheetById(claim.wbsSheetId);

      if (wbs && isWbsSheetName_(wbs.getName())) {
        generateScheduleForWbsSheet_(ss, wbs);
      }
    } finally {
      PropertiesService.getDocumentProperties().deleteProperty(claim.propertyKey);
    }

    processedCount++;
  }

  if (hasPendingParallelScheduleQueue_()) scheduleNextParallelScheduleTrigger_();
}

function claimNextQueuedWbsSchedule_(options) {
  const lock = LockService.getDocumentLock();
  const shouldSkipIfBusy = options && options.skipIfBusy;
  const hasLock = shouldSkipIfBusy
    ? lock.tryLock(1)
    : lock.tryLock(SCHEDULE_GENERATION_LOCK_TIMEOUT_MS);

  if (!hasLock) {
    if (shouldSkipIfBusy) return null;
    throw new Error(SCHEDULE_GENERATION_BUSY_MESSAGE);
  }

  try {
    const properties = PropertiesService.getDocumentProperties();
    const spreadsheetId = properties.getProperty(PARALLEL_SCHEDULE_SPREADSHEET_ID_PROPERTY);
    const allProperties = properties.getProperties();
    const propertyKey = Object.keys(allProperties).find(key => {
      return key.indexOf(PARALLEL_SCHEDULE_QUEUE_PROPERTY_PREFIX) === 0 && allProperties[key] === 'PENDING';
    });

    if (!spreadsheetId || !propertyKey) return null;

    properties.setProperty(propertyKey, 'RUNNING');
    return {
      spreadsheetId,
      propertyKey,
      wbsSheetId: Number(propertyKey.slice(PARALLEL_SCHEDULE_QUEUE_PROPERTY_PREFIX.length))
    };
  } finally {
    lock.releaseLock();
  }
}

function clearParallelScheduleQueue_() {
  const properties = PropertiesService.getDocumentProperties();
  const allProperties = properties.getProperties();

  Object.keys(allProperties).forEach(key => {
    if (key.indexOf(PARALLEL_SCHEDULE_QUEUE_PROPERTY_PREFIX) === 0) {
      properties.deleteProperty(key);
    }
  });
}

function getParallelScheduleQueuePropertyKey_(wbsSheetId) {
  return `${PARALLEL_SCHEDULE_QUEUE_PROPERTY_PREFIX}${wbsSheetId}`;
}

function hasPendingParallelScheduleQueue_() {
  const allProperties = PropertiesService.getDocumentProperties().getProperties();
  return Object.keys(allProperties).some(key => {
    return key.indexOf(PARALLEL_SCHEDULE_QUEUE_PROPERTY_PREFIX) === 0 && allProperties[key] === 'PENDING';
  });
}

function scheduleNextParallelScheduleTrigger_() {
  const hasExistingWorker = ScriptApp.getProjectTriggers().some(trigger => {
    return trigger.getHandlerFunction() === PARALLEL_SCHEDULE_TRIGGER_HANDLER;
  });
  if (hasExistingWorker) return;

  ScriptApp.newTrigger(PARALLEL_SCHEDULE_TRIGGER_HANDLER)
    .timeBased()
    .after(PARALLEL_SCHEDULE_TRIGGER_DELAY_MS)
    .create();
}

function deleteParallelScheduleTriggers_() {
  ScriptApp.getProjectTriggers().forEach(trigger => {
    if (trigger.getHandlerFunction() === PARALLEL_SCHEDULE_TRIGGER_HANDLER) {
      ScriptApp.deleteTrigger(trigger);
    }
  });
}

function deleteCurrentParallelScheduleTrigger_(e) {
  const eventUid = e && e.triggerUid ? e.triggerUid : null;
  const triggers = ScriptApp.getProjectTriggers().filter(trigger => {
    return trigger.getHandlerFunction() === PARALLEL_SCHEDULE_TRIGGER_HANDLER;
  });

  if (eventUid) {
    const currentTrigger = triggers.find(trigger => trigger.getUniqueId && trigger.getUniqueId() === eventUid);
    if (currentTrigger) {
      ScriptApp.deleteTrigger(currentTrigger);
      return;
    }
  }

  if (triggers.length > 0) {
    ScriptApp.deleteTrigger(triggers[0]);
  }
}

function generateScheduleForWbsSheetWithLock_(ss, wbs, options) {
  return runWithScheduleGenerationLock_(() => generateScheduleForWbsSheet_(ss, wbs), options);
}

function runWithScheduleGenerationLock_(callback, options) {
  const lock = LockService.getDocumentLock();
  const shouldSkipIfBusy = options && options.skipIfBusy;
  const hasLock = shouldSkipIfBusy
    ? lock.tryLock(1)
    : lock.tryLock(SCHEDULE_GENERATION_LOCK_TIMEOUT_MS);

  if (!hasLock) {
    if (shouldSkipIfBusy) return false;
    throw new Error(SCHEDULE_GENERATION_BUSY_MESSAGE);
  }

  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}

function generateScheduleForWbsSheet_(ss, wbs) {
  const sched = getOrCreateSchedulingSheet_(ss, wbs);
  const pert = getOrCreatePertSheet_(ss, wbs);
  ensureSheetSize_(wbs, 2, 5);
  const wbsHeaders = wbs.getRange(1, 4, 1, 2).getValues()[0];
  if (/^DURATIONS?$/.test(canonicalizeHeader_(wbsHeaders[0])) && wbsHeaders[1] === '') {
    wbs.getRange(1, 5).setValue('Cost');
  }
  const lastRow = wbs.getLastRow();

  if (lastRow < 2) {
    clearSchedule_(sched);
    clearPertDiagram_(pert);
    clearExistingSCurve_(ss, wbs);
    return;
  }

  const rows = wbs.getRange(2, 1, lastRow - 1, 5).getValues();
  const activities = parseAndValidateWbs_(rows, wbs.getName());

  if (activities.length === 0) {
    clearSchedule_(sched);
    clearPertDiagram_(pert);
    clearExistingSCurve_(ss, wbs);
    return;
  }

  const scheduleModel = buildScheduleModel_(activities);

  const sCurve = getOrCreateSCurveSheet_(ss, wbs);
  orderGeneratedTabs_(ss, wbs, sched, sCurve, pert);
  renderSchedule_(sched, scheduleModel.schedule);
  renderSCurve_(sCurve, scheduleModel.schedule);
  renderPertDiagram_(pert, scheduleModel.schedule);
}

function getWbsSheets_(ss) {
  return ss.getSheets().filter(sheet => isWbsSheetName_(sheet.getName()));
}

function isWbsSheetName_(sheetName) {
  WBS_SHEET_NAME_PATTERN.lastIndex = 0;
  return WBS_SHEET_NAME_PATTERN.test(sheetName) && !isSchedulingSheetName_(sheetName) && !isPertSheetName_(sheetName);
}

function isSchedulingSheetName_(sheetName) {
  return /Scheduling/i.test(sheetName);
}

function isPertSheetName_(sheetName) {
  return /PERT/i.test(sheetName);
}

function getOrCreateSchedulingSheet_(ss, wbs) {
  const existingMappedSheet = getMappedSchedulingSheet_(ss, wbs);
  if (existingMappedSheet) return existingMappedSheet;

  const schedulingSheetName = getAvailableSchedulingSheetName_(ss, wbs);
  const existingSheet = ss.getSheetByName(schedulingSheetName);
  const sched = existingSheet || ss.insertSheet(schedulingSheetName, wbs.getIndex());
  saveSchedulingSheetMapping_(wbs, sched);
  return sched;
}

function getOrCreatePertSheet_(ss, wbs) {
  const existingMappedSheet = getMappedPertSheet_(ss, wbs);
  if (existingMappedSheet) return existingMappedSheet;

  const pertSheetName = getAvailablePertSheetName_(ss, wbs);
  const existingSheet = ss.getSheetByName(pertSheetName);
  const pert = existingSheet || ss.insertSheet(pertSheetName, wbs.getIndex() + 1);
  savePertSheetMapping_(wbs, pert);
  return pert;
}

function getMappedPertSheet_(ss, wbs) {
  const sheetId = PropertiesService.getDocumentProperties().getProperty(getPertSheetPropertyKey_(wbs));
  if (!sheetId) return null;

  const pert = ss.getSheetById(Number(sheetId));
  return pert && !isWbsSheetName_(pert.getName()) ? pert : null;
}

function savePertSheetMapping_(wbs, pert) {
  PropertiesService.getDocumentProperties().setProperty(getPertSheetPropertyKey_(wbs), String(pert.getSheetId()));
}

function getPertSheetPropertyKey_(wbs) {
  return `${PERT_SHEET_ID_PROPERTY_PREFIX}${wbs.getSheetId()}`;
}

function getAvailablePertSheetName_(ss, wbs) {
  const baseName = getPertSheetName_(wbs.getName());
  const baseSheet = ss.getSheetByName(baseName);
  if (!baseSheet || !isPertSheetMappedToOtherWbs_(baseSheet, wbs)) return baseName;

  for (let counter = 2; counter < 1000; counter++) {
    const suffix = ` ${counter}`;
    const candidate = `${baseName.slice(0, MAX_SHEET_NAME_LENGTH - suffix.length)}${suffix}`;
    const candidateSheet = ss.getSheetByName(candidate);
    if (!candidateSheet || !isPertSheetMappedToOtherWbs_(candidateSheet, wbs)) return candidate;
  }

  throw new Error(`Could not create a unique PERT Diagram tab for ${wbs.getName()}.`);
}

function isPertSheetMappedToOtherWbs_(pert, wbs) {
  const currentPropertyKey = getPertSheetPropertyKey_(wbs);
  const currentPertSheetId = String(pert.getSheetId());
  const properties = PropertiesService.getDocumentProperties().getProperties();

  return Object.keys(properties).some(key => {
    return key !== currentPropertyKey &&
      key.indexOf(PERT_SHEET_ID_PROPERTY_PREFIX) === 0 &&
      properties[key] === currentPertSheetId;
  });
}

function getPertSheetName_(wbsSheetName) {
  if (wbsSheetName === DEFAULT_WBS_SHEET_NAME) return DEFAULT_PERT_SHEET_NAME;

  WBS_SHEET_NAME_REPLACEMENT_PATTERN.lastIndex = 0;
  const pertSheetName = wbsSheetName.replace(WBS_SHEET_NAME_REPLACEMENT_PATTERN, 'PERT Diagram').trim();
  return truncateSheetName_(pertSheetName || DEFAULT_PERT_SHEET_NAME);
}

function getMappedSchedulingSheet_(ss, wbs) {
  const sheetId = PropertiesService.getDocumentProperties().getProperty(getSchedulingSheetPropertyKey_(wbs));
  if (!sheetId) return null;

  const sched = ss.getSheetById(Number(sheetId));
  return sched && !isWbsSheetName_(sched.getName()) ? sched : null;
}

function saveSchedulingSheetMapping_(wbs, sched) {
  PropertiesService.getDocumentProperties().setProperty(getSchedulingSheetPropertyKey_(wbs), String(sched.getSheetId()));
}

function getSchedulingSheetPropertyKey_(wbs) {
  return `${SCHEDULING_SHEET_ID_PROPERTY_PREFIX}${wbs.getSheetId()}`;
}

function getAvailableSchedulingSheetName_(ss, wbs) {
  const baseName = getSchedulingSheetName_(wbs.getName());
  const baseSheet = ss.getSheetByName(baseName);
  if (!baseSheet || !isSchedulingSheetMappedToOtherWbs_(baseSheet, wbs)) return baseName;

  for (let counter = 2; counter < 1000; counter++) {
    const suffix = ` ${counter}`;
    const candidate = `${baseName.slice(0, MAX_SHEET_NAME_LENGTH - suffix.length)}${suffix}`;
    const candidateSheet = ss.getSheetByName(candidate);
    if (!candidateSheet || !isSchedulingSheetMappedToOtherWbs_(candidateSheet, wbs)) return candidate;
  }

  throw new Error(`Could not create a unique Scheduling tab for ${wbs.getName()}.`);
}

function isSchedulingSheetMappedToOtherWbs_(sched, wbs) {
  const currentPropertyKey = getSchedulingSheetPropertyKey_(wbs);
  const currentScheduleSheetId = String(sched.getSheetId());
  const properties = PropertiesService.getDocumentProperties().getProperties();

  return Object.keys(properties).some(key => {
    return key !== currentPropertyKey &&
      key.indexOf(SCHEDULING_SHEET_ID_PROPERTY_PREFIX) === 0 &&
      properties[key] === currentScheduleSheetId;
  });
}

function getSchedulingSheetName_(wbsSheetName) {
  if (wbsSheetName === DEFAULT_WBS_SHEET_NAME) return DEFAULT_SCHED_SHEET_NAME;

  WBS_SHEET_NAME_REPLACEMENT_PATTERN.lastIndex = 0;
  const schedulingSheetName = wbsSheetName.replace(WBS_SHEET_NAME_REPLACEMENT_PATTERN, 'Scheduling').trim();
  return truncateSheetName_(schedulingSheetName || DEFAULT_SCHED_SHEET_NAME);
}

function truncateSheetName_(sheetName) {
  return sheetName.slice(0, MAX_SHEET_NAME_LENGTH);
}

function parseAndValidateWbs_(rows, wbsSheetName) {
  const activities = [];
  const idSet = new Set();
  const idByCanonicalId = new Map();
  const errors = [];

  rows.forEach((row, index) => {
    const sheetRow = index + 2;

    if (isBlankWbsRow_(row)) return;

    if (isWbsHeaderRow_(row)) return;

    const id = normalizeId_(row[0]);
    const canonicalId = canonicalizeActivityId_(id);
    const name = String(row[1] || '').trim();
    const predecessors = parsePredecessors_(row[2]);
    const duration = Number(row[3]);
    const cost = row[4] === '' || row[4] == null ? 0 : Number(row[4]);
    if (!Number.isFinite(cost) || cost < 0) errors.push(`${wbsSheetName} row ${sheetRow}: Cost must be a nonnegative number.`);

    if (!id) errors.push(`${wbsSheetName} row ${sheetRow}: missing Activity ID.`);
    if (id && idSet.has(canonicalId)) errors.push(`${wbsSheetName} row ${sheetRow}: duplicate Activity ID "${id}".`);
    if (!name) errors.push(`${wbsSheetName} row ${sheetRow}: missing Activity Description.`);
    if (!Number.isFinite(duration) || duration <= 0) {
      errors.push(`${wbsSheetName} row ${sheetRow}: Duration must be a positive number.`);
    }

    if (id) {
      idSet.add(canonicalId);
      if (!idByCanonicalId.has(canonicalId)) idByCanonicalId.set(canonicalId, id);
    }
    activities.push({ id, name, predecessors, duration, cost, sourceRow: sheetRow });
  });

  activities.forEach(activity => {
    activity.predecessors = activity.predecessors.map(predecessor => {
      const canonicalPredecessor = canonicalizeActivityId_(predecessor);
      return idByCanonicalId.get(canonicalPredecessor) || predecessor;
    });

    activity.predecessors.forEach(predecessor => {
      const canonicalPredecessor = canonicalizeActivityId_(predecessor);
      if (!idSet.has(canonicalPredecessor)) {
        errors.push(`${wbsSheetName} row ${activity.sourceRow}: invalid predecessor "${predecessor}" for Activity ID "${activity.id}".`);
      }
      if (canonicalPredecessor === canonicalizeActivityId_(activity.id)) {
        errors.push(`${wbsSheetName} row ${activity.sourceRow}: activity cannot be its own predecessor.`);
      }
    });
  });

  if (errors.length > 0) {
    throw new Error(`WBS validation failed:\n${errors.join('\n')}`);
  }

  return activities;
}

function buildScheduleModel_(activities) {
  const orderedActivities = topologicalSort_(activities);
  return {
    orderedActivities,
    schedule: computeSchedule_(orderedActivities),
  };
}

function topologicalSort_(activities) {
  const byId = new Map(activities.map(activity => [activity.id, activity]));
  const inDegreeById = new Map(activities.map(activity => [activity.id, activity.predecessors.length]));
  const successorsById = new Map(activities.map(activity => [activity.id, []]));
  const queue = [];
  const ordered = [];

  activities.forEach(activity => {
    activity.predecessors.forEach(predecessorId => successorsById.get(predecessorId).push(activity.id));
    if (activity.predecessors.length === 0) queue.push(activity);
  });

  queue.sort(compareActivitiesBySourceOrder_);

  while (queue.length > 0) {
    const activity = queue.shift();
    ordered.push(activity);

    successorsById.get(activity.id).forEach(successorId => {
      const nextInDegree = inDegreeById.get(successorId) - 1;
      inDegreeById.set(successorId, nextInDegree);

      if (nextInDegree === 0) {
        insertSortedActivity_(queue, byId.get(successorId), compareActivitiesBySourceOrder_);
      }
    });
  }

  if (ordered.length !== activities.length) {
    throw new Error(`Circular dependency detected: ${getDependencyCyclePath_(activities, successorsById)}`);
  }

  return ordered;
}

function compareActivitiesBySourceOrder_(a, b) {
  const sourceDelta = (a.sourceRow || 0) - (b.sourceRow || 0);
  if (sourceDelta !== 0) return sourceDelta;
  return String(a.id).localeCompare(String(b.id));
}

function insertSortedActivity_(queue, activity, compareFunction) {
  let insertIndex = queue.length;

  while (insertIndex > 0 && compareFunction(queue[insertIndex - 1], activity) > 0) {
    insertIndex--;
  }

  queue.splice(insertIndex, 0, activity);
}

function getDependencyCyclePath_(activities, successorsById) {
  const remainingIds = new Set(activities.map(activity => activity.id));
  const visited = new Set();
  const stack = new Set();
  const path = [];

  function visit(id) {
    if (stack.has(id)) {
      const cycleStart = path.indexOf(id);
      return path.slice(cycleStart).concat(id).join(' -> ');
    }

    if (visited.has(id)) return null;

    visited.add(id);
    stack.add(id);
    path.push(id);

    const successors = successorsById.get(id) || [];
    for (let index = 0; index < successors.length; index++) {
      const cyclePath = visit(successors[index]);
      if (cyclePath) return cyclePath;
    }

    stack.delete(id);
    path.pop();
    remainingIds.delete(id);
    return null;
  }

  for (let index = 0; index < activities.length; index++) {
    const cyclePath = visit(activities[index].id);
    if (cyclePath) return cyclePath;
  }

  return Array.from(remainingIds).join(' -> ') || 'unknown cycle';
}

function computeSchedule_(orderedActivities) {
  const scheduleById = new Map();
  const successorsById = new Map(orderedActivities.map(activity => [activity.id, []]));

  orderedActivities.forEach(activity => {
    activity.predecessors.forEach(predecessorId => {
      successorsById.get(predecessorId).push(activity.id);
    });
  });

  orderedActivities.forEach(activity => {
    const latestPredecessorEarlyFinish = activity.predecessors.reduce((latestFinish, predecessorId) => {
      return Math.max(latestFinish, scheduleById.get(predecessorId).earlyFinish);
    }, 0);

    const earlyStart = activity.predecessors.length ? latestPredecessorEarlyFinish + 1 : 1;
    const earlyFinish = earlyStart + activity.duration - 1;

    scheduleById.set(activity.id, {
      id: activity.id,
      name: activity.name,
      predecessors: activity.predecessors,
      duration: activity.duration,
      cost: activity.cost || 0,
      earlyStart,
      earlyFinish,
      lateStart: null,
      lateFinish: null,
      sourceRow: activity.sourceRow,
      successors: successorsById.get(activity.id),
      slack: null,
      isCritical: false,
    });
  });

  const projectFinish = Math.max(...Array.from(scheduleById.values()).map(activity => activity.earlyFinish));

  orderedActivities.slice().reverse().forEach(activity => {
    const scheduledActivity = scheduleById.get(activity.id);
    const successors = successorsById.get(activity.id);

    if (successors.length === 0) {
      scheduledActivity.lateFinish = projectFinish;
    } else {
      scheduledActivity.lateFinish = Math.min(...successors.map(successorId => scheduleById.get(successorId).lateStart)) - 1;
    }

    scheduledActivity.lateStart = scheduledActivity.lateFinish - scheduledActivity.duration + 1;
    scheduledActivity.slack = scheduledActivity.lateStart - scheduledActivity.earlyStart;
    scheduledActivity.isCritical = scheduledActivity.slack === 0;
  });

  return Array.from(scheduleById.values()).sort((a, b) => a.sourceRow - b.sourceRow);
}

function renderSchedule_(sched, schedule) {
  clearSchedule_(sched);

  if (schedule.length === 0) return;

  const output = schedule.map(activity => [
    activity.id,
    activity.name,
    activity.predecessors.length ? activity.predecessors.join(',') : '-',
    activity.duration,
    activity.earlyStart,
    activity.earlyFinish,
    activity.lateStart,
    activity.lateFinish,
  ]);

  const maxFinish = Math.max(...schedule.map(activity => activity.lateFinish));
  const timeline = Array.from({ length: maxFinish }, (_, index) => index + 1);
  ensureSheetSize_(sched, SCHED_FIRST_DATA_ROW + output.length - 1, timeline.length + GANTT_FIRST_COLUMN - 1);
  trimExtraScheduleColumns_(sched, timeline.length + GANTT_FIRST_COLUMN - 1);

  renderScheduleTitle_(sched);

  const tableHeaderRange = sched.getRange(SCHED_HEADER_ROW, 1, 1, 8);
  tableHeaderRange.setValues([['Activity ID', 'Activity Description', 'Predecessor', 'Duration', 'Early Start', 'Early Finish', 'Late Start', 'Late Finish']]);
  sched.getRange(SCHED_FIRST_DATA_ROW, 1, output.length, 8).setValues(output);
  sched.getRange(SCHED_FIRST_DATA_ROW, 1, output.length, 1).setHorizontalAlignment('center');
  sched.getRange(SCHED_FIRST_DATA_ROW, 3, output.length, 6).setHorizontalAlignment('center');
  sched.autoResizeColumn(2);

  renderTimelineHeaders_(sched, timeline);
  tableHeaderRange
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');

  const backgrounds = schedule.map(activity => timeline.map(day => {
    return day >= activity.earlyStart && day <= activity.earlyFinish ? '#4CAF50' : null;
  }));
  const ganttValues = schedule.map(activity => timeline.map(day => {
    const durationLabelDay = activity.earlyStart + Math.ceil(activity.duration / 2) - 1;
    return day === durationLabelDay ? activity.duration : '';
  }));
  const ganttFontWeights = ganttValues.map(row => row.map(value => value === '' ? 'normal' : 'bold'));
  const ganttRange = sched.getRange(SCHED_FIRST_DATA_ROW, GANTT_FIRST_COLUMN, backgrounds.length, timeline.length);
  ganttRange
    .setValues(ganttValues)
    .setBackgrounds(backgrounds)
    .setFontWeights(ganttFontWeights)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  styleSchedule_(sched, output.length, timeline.length);
  resizeGanttCells_(sched, output.length, timeline.length);
  sched.setFrozenRows(SCHED_TIMELINE_DAYS_ROW);
  sched.setFrozenColumns(GANTT_FIRST_COLUMN - 1);
}

function renderPertDiagram_(pert, schedule) {
  pert.setFrozenRows(0);
  pert.setHiddenGridlines(true);

  if (schedule.length === 0) {
    clearPertDiagram_(pert);
    return;
  }

  const pertActivities = addPertMilestones_(schedule);
  const layout = buildPertLayout_(pertActivities);
  const rowsNeeded = Math.max(10, layout.maxNodeRow + PERT_NODE_HEIGHT + 3);
  const columnsNeeded = Math.max(12, PERT_FIRST_NODE_COLUMN + (layout.maxRenderedLevel + 1) * PERT_NODE_COLUMN_SPACING);
  preparePertDiagramSheet_(pert, rowsNeeded, columnsNeeded);
  resizePertCells_(pert, rowsNeeded, columnsNeeded);

  const pertTitleRange = pert.getRange(1, 1, 1, columnsNeeded);
  breakApartOverlappingMergedRanges_(pertTitleRange);
  pertTitleRange
    .mergeAcross()
    .setValue('PERT DIAGRAM')
    .setFontWeight('bold')
    .setFontSize(14)
    .setHorizontalAlignment('center')
    .setBackground('#1f4e79')
    .setFontColor('#ffffff');
  const pertDescriptionRange = pert.getRange(2, 1, 1, columnsNeeded);
  breakApartOverlappingMergedRanges_(pertDescriptionRange);
  pertDescriptionRange
    .mergeAcross()
    .setValue('Each node shows ES, Duration, EF on top; Activity ID in the middle; and LS, Slack, LF on the bottom. Dependency arrows are rendered as visible connectors between nodes.')
    .setHorizontalAlignment('center')
    .setWrap(true)
    .setBackground('#ddebf7');

  renderPertNodes_(pert, pertActivities, layout);

  // Place nodes before creating dependency arrows so route generation is based on
  // fixed box positions. Grid-based fallback arrows must be painted under the
  // nodes because they update spreadsheet cells across the whole diagram.
  const shouldRepaintNodes = renderPertArrows_(pert, pertActivities, layout, rowsNeeded, columnsNeeded);
  if (shouldRepaintNodes) renderPertNodes_(pert, pertActivities, layout);

  renderPertLegend_(pert, rowsNeeded, columnsNeeded);
}

function renderPertNodes_(pert, pertActivities, layout) {
  pertActivities.forEach(activity => {
    const position = layout.positions.get(activity.id);
    const row = getPertNodeRow_(position);
    const col = getPertNodeColumn_(position);
    renderPertNode_(pert, row, col, activity);
  });
}

function addPertMilestones_(schedule) {
  if (schedule.length === 0) return [];

  const projectFinish = Math.max(...schedule.map(activity => activity.earlyFinish));
  const startActivityIds = schedule
    .filter(activity => activity.predecessors.length === 0)
    .map(activity => activity.id);
  const finishActivityIds = schedule
    .filter(activity => activity.successors.length === 0)
    .map(activity => activity.id);
  const startMilestone = createPertMilestone_(PERT_START_MILESTONE_ID, [], startActivityIds, 0, 0);
  const finishMilestone = createPertMilestone_(PERT_FINISH_MILESTONE_ID, finishActivityIds, [], projectFinish + 1, schedule.length + 1);
  const activitiesWithMilestones = schedule.map(activity => {
    const hasNoPredecessors = activity.predecessors.length === 0;
    const hasNoSuccessors = activity.successors.length === 0;

    return Object.assign({}, activity, {
      predecessors: hasNoPredecessors ? [PERT_START_MILESTONE_ID] : activity.predecessors.slice(),
      successors: hasNoSuccessors ? [PERT_FINISH_MILESTONE_ID] : activity.successors.slice(),
      isPertMilestone: false,
    });
  });

  return [startMilestone].concat(activitiesWithMilestones, finishMilestone);
}

function createPertMilestone_(id, predecessors, successors, day, sourceRow) {
  return {
    id,
    name: id,
    predecessors,
    duration: 0,
    earlyStart: day,
    earlyFinish: day,
    lateStart: day,
    lateFinish: day,
    sourceRow,
    successors,
    slack: 0,
    isCritical: true,
    isPertMilestone: true,
  };
}

function buildPertLayout_(schedule) {
  const levelById = buildPertLevelMap_(schedule);
  const activitiesByLevel = new Map();
  let maxLevel = 0;

  schedule.forEach(activity => {
    const level = levelById.get(activity.id) || 0;
    if (!activitiesByLevel.has(level)) activitiesByLevel.set(level, []);
    activitiesByLevel.get(level).push(activity);
    maxLevel = Math.max(maxLevel, level);
  });

  for (let level = 0; level <= maxLevel; level++) {
    const activities = activitiesByLevel.get(level) || [];
    activities.sort(comparePertActivitiesBySourceOrder_);
    activitiesByLevel.set(level, activities);
  }

  let laneById = createPertLaneMap_(activitiesByLevel, maxLevel);
  for (let sweep = 0; sweep < PERT_LAYOUT_ORDERING_SWEEPS; sweep++) {
    for (let level = 1; level <= maxLevel; level++) {
      sortPertLevelByNeighborLanes_(activitiesByLevel.get(level), laneById, 'predecessors');
      laneById = createPertLaneMap_(activitiesByLevel, maxLevel);
    }

    for (let level = maxLevel - 1; level >= 0; level--) {
      sortPertLevelByNeighborLanes_(activitiesByLevel.get(level), laneById, 'successors');
      laneById = createPertLaneMap_(activitiesByLevel, maxLevel);
    }
  }

  const positions = new Map();
  let maxLane = 0;
  for (let level = 0; level <= maxLevel; level++) {
    const activities = activitiesByLevel.get(level) || [];
    const levelTopOffsetRows = getCenteredPertLevelOffsetRows_(activities, activitiesByLevel);
    activities.forEach((activity, lane) => {
      const band = Math.floor(level / PERT_MAX_LEVELS_PER_ROW_BAND);
      const renderedLevel = level % PERT_MAX_LEVELS_PER_ROW_BAND;
      const rowBandOffset = band * getPertRowBandHeight_(activitiesByLevel);
      const levelRowSpacing = getPertAdaptiveLevelRowSpacing_(activities);
      const rowOffset = rowBandOffset + levelTopOffsetRows + lane * levelRowSpacing;
      positions.set(activity.id, { level, renderedLevel, band, lane, rowOffset });
      maxLane = Math.max(maxLane, Math.ceil(rowOffset / PERT_NODE_ROW_SPACING));
    });
  }

  alignPertRowsToDependencyCentres_(schedule, positions);
  alignPertFinishMilestoneRow_(schedule, positions);
  expandPertRowsForArrowClearance_(schedule, positions);
  nudgePertRowsForFanClarity_(schedule, positions);
  lowerPertLongSpanSourcesAwayFromDirectArrows_(schedule, positions);
  nudgePertRowsAwayFromDirectArrows_(schedule, positions);
  nudgePertRowsAwayFromDirectArrowCrossings_(schedule, positions);
  enforcePertNodeVerticalGaps_(positions);
  optimizePertNodePlacement_(schedule, positions);
  normalizePertRowsToTop_(positions);

  return {
    positions,
    maxLane,
    maxLevel,
    maxRenderedLevel: Math.min(maxLevel, PERT_MAX_LEVELS_PER_ROW_BAND - 1),
    maxNodeRow: getMaxPertNodeRow_(positions),
  };
}


// Improve the existing layout by accepting only changes that lower the
// number of blocked connectors and crossings. Keep each node in its column.
function optimizePertNodePlacement_(schedule, positions) {
  if (schedule.length > 60 || schedule.length < 3) return;

  const columns = new Map();
  schedule.forEach(activity => {
    const position = positions.get(activity.id);
    if (!position) return;
    const key = position.band + ':' + position.renderedLevel;
    if (!columns.has(key)) columns.set(key, []);
    columns.get(key).push(position);
  });

  let bestScore = scorePertNodePlacement_(schedule, positions);
  let evaluations = 0;
  const maxEvaluations = 250;
  for (let pass = 0; pass < 4 && evaluations < maxEvaluations; pass++) {
    let improved = false;
    columns.forEach(column => {
      if (evaluations >= maxEvaluations || column.length < 2) return;
      column.sort((a, b) => a.rowOffset - b.rowOffset);
      for (let index = 0; index < column.length - 1 && evaluations < maxEvaluations; index++) {
        const first = column[index];
        const second = column[index + 1];
        const firstRow = first.rowOffset;
        const secondRow = second.rowOffset;
        first.rowOffset = secondRow;
        second.rowOffset = firstRow;
        const score = scorePertNodePlacement_(schedule, positions);
        evaluations++;
        if (score < bestScore) {
          bestScore = score;
          improved = true;
        } else {
          first.rowOffset = firstRow;
          second.rowOffset = secondRow;
        }
      }
    });
    if (!improved) break;
  }
}

function scorePertNodePlacement_(schedule, positions) {
  const activityById = new Map(schedule.map(activity => [activity.id, activity]));
  const segments = buildPertDirectArrowSegments_(schedule, activityById, positions);
  let blocked = 0;
  let crossings = 0;
  let length = 0;
  segments.forEach(segment => {
    if (findPertNodeBlockingDirectArrow_(positions, segment.sourceId, segment.targetId, segment.start, segment.end)) blocked++;
    length += Math.hypot(segment.end.x - segment.start.x, segment.end.y - segment.start.y);
  });
  for (let firstIndex = 0; firstIndex < segments.length; firstIndex++) {
    const first = segments[firstIndex];
    for (let secondIndex = firstIndex + 1; secondIndex < segments.length; secondIndex++) {
      const second = segments[secondIndex];
      if (doPertArrowSegmentsShareEndpoint_(first, second)) continue;
      if (doPertLineSegmentsIntersect_(first.start, first.end, second.start, second.end)) crossings++;
    }
  }
  // Prefer fewer obstacles first, then fewer crossings, then shorter edges.
  return blocked * 100000000 + crossings * 100000 + length;
}

function alignPertRowsToDependencyCentres_(schedule, positions) {
  const maxLevel = schedule.reduce((maximumLevel, activity) => {
    const position = positions.get(activity.id);
    return position ? Math.max(maximumLevel, position.level) : maximumLevel;
  }, 0);

  for (let sweep = 0; sweep < PERT_LAYOUT_ROW_ALIGNMENT_SWEEPS; sweep++) {
    for (let level = 1; level <= maxLevel; level++) {
      alignPertLevelRowsToNeighborCentres_(schedule, positions, level, 'predecessors');
    }

    for (let level = maxLevel - 1; level >= 0; level--) {
      alignPertLevelRowsToNeighborCentres_(schedule, positions, level, 'successors');
    }
  }
}

function alignPertLevelRowsToNeighborCentres_(schedule, positions, level, neighborKey) {
  const levelActivities = schedule
    .filter(activity => {
      const position = positions.get(activity.id);
      return position && position.level === level;
    })
    .map(activity => {
      return {
        activity,
        position: positions.get(activity.id),
        desiredRowOffset: getPertDesiredNeighborRowOffset_(activity, positions, neighborKey),
      };
    });

  if (levelActivities.length < 2) return;

  levelActivities.sort((a, b) => {
    const desiredDelta = a.desiredRowOffset - b.desiredRowOffset;
    if (desiredDelta !== 0) return desiredDelta;
    const sourceDelta = (a.activity.sourceRow || 0) - (b.activity.sourceRow || 0);
    if (sourceDelta !== 0) return sourceDelta;
    return String(a.activity.id).localeCompare(String(b.activity.id));
  });

  const minimumRowGap = PERT_NODE_HEIGHT + 1;
  let previousRowOffset = null;
  levelActivities.forEach(item => {
    const nextRowOffset = previousRowOffset === null
      ? Math.max(0, Math.round(item.desiredRowOffset))
      : Math.max(Math.round(item.desiredRowOffset), previousRowOffset + minimumRowGap);

    item.position.rowOffset = nextRowOffset;
    previousRowOffset = nextRowOffset;
  });

  compressPertAlignedLevelRows_(levelActivities, minimumRowGap);
}

function getPertDesiredNeighborRowOffset_(activity, positions, neighborKey) {
  const neighborRows = (activity[neighborKey] || [])
    .map(id => positions.get(id))
    .filter(position => position)
    .map(position => position.rowOffset)
    .sort((a, b) => a - b);

  if (neighborRows.length === 0) {
    const currentPosition = positions.get(activity.id);
    return currentPosition ? currentPosition.rowOffset : 0;
  }

  const medianIndex = Math.floor(neighborRows.length / 2);
  const medianRow = neighborRows.length % 2
    ? neighborRows[medianIndex]
    : (neighborRows[medianIndex - 1] + neighborRows[medianIndex]) / 2;
  const averageRow = neighborRows.reduce((sum, rowOffset) => sum + rowOffset, 0) / neighborRows.length;

  return (medianRow + averageRow) / 2;
}

function compressPertAlignedLevelRows_(levelActivities, minimumRowGap) {
  for (let index = levelActivities.length - 2; index >= 0; index--) {
    const current = levelActivities[index];
    const next = levelActivities[index + 1];
    const highestAllowedRowOffset = next.position.rowOffset - minimumRowGap;
    const desiredRowOffset = Math.max(0, Math.round(current.desiredRowOffset));
    const compressedRowOffset = Math.max(desiredRowOffset, Math.min(current.position.rowOffset, highestAllowedRowOffset));

    current.position.rowOffset = Math.max(0, compressedRowOffset);
  }
}

function enforcePertNodeVerticalGaps_(positions) {
  const minimumRowGap = PERT_NODE_HEIGHT + 1;
  const positionsByRenderedColumn = new Map();

  positions.forEach(position => {
    const key = `${position.band || 0}:${position.renderedLevel}`;
    if (!positionsByRenderedColumn.has(key)) positionsByRenderedColumn.set(key, []);
    positionsByRenderedColumn.get(key).push(position);
  });

  positionsByRenderedColumn.forEach(columnPositions => {
    columnPositions
      .sort((a, b) => a.rowOffset - b.rowOffset || a.lane - b.lane)
      .reduce((previousPosition, currentPosition) => {
        if (previousPosition && currentPosition.rowOffset - previousPosition.rowOffset < minimumRowGap) {
          currentPosition.rowOffset = previousPosition.rowOffset + minimumRowGap;
        }
        return currentPosition;
      }, null);
  });
}

function normalizePertRowsToTop_(positions) {
  let minimumRowOffset = null;
  positions.forEach(position => {
    minimumRowOffset = minimumRowOffset === null
      ? position.rowOffset
      : Math.min(minimumRowOffset, position.rowOffset);
  });

  if (!minimumRowOffset || minimumRowOffset <= 0) return;
  positions.forEach(position => {
    position.rowOffset -= minimumRowOffset;
  });
}

function alignPertFinishMilestoneRow_(schedule, positions) {
  const finishPosition = positions.get(PERT_FINISH_MILESTONE_ID);
  if (!finishPosition) return;

  const finishActivity = schedule.find(activity => activity.id === PERT_FINISH_MILESTONE_ID);
  if (!finishActivity || finishActivity.predecessors.length === 0) return;

  const predecessorRows = finishActivity.predecessors
    .map(predecessorId => positions.get(predecessorId))
    .filter(position => position)
    .map(position => position.rowOffset);

  if (predecessorRows.length === 0) return;

  const averagePredecessorRow = predecessorRows.reduce((sum, rowOffset) => sum + rowOffset, 0) / predecessorRows.length;
  finishPosition.rowOffset = Math.max(0, Math.round(averagePredecessorRow / PERT_MIN_TERMINAL_ROW_SPACING) * PERT_MIN_TERMINAL_ROW_SPACING);
}


function expandPertRowsForArrowClearance_(schedule, positions) {
  const activityById = new Map(schedule.map(activity => [activity.id, activity]));
  let changed = true;
  let passCount = 0;
  const maxPasses = Math.max(1, schedule.length * 2);

  while (changed && passCount < maxPasses) {
    changed = false;
    passCount++;

    schedule.forEach(activity => {
      const sourcePosition = positions.get(activity.id);
      if (!sourcePosition) return;

      activity.successors.forEach(successorId => {
        const successor = activityById.get(successorId);
        const targetPosition = positions.get(successorId);
        if (!successor || !targetPosition) return;

        const rowDelta = targetPosition.rowOffset - sourcePosition.rowOffset;
        if (rowDelta === 0 || Math.abs(rowDelta) >= PERT_MIN_CONNECTED_NODE_ROW_DELTA) return;

        const rowsToAdd = PERT_MIN_CONNECTED_NODE_ROW_DELTA - Math.abs(rowDelta);
        const positionToMove = rowDelta > 0 ? targetPosition : sourcePosition;
        shiftPertPositionAndLaterRows_(positions, positionToMove, rowsToAdd);
        changed = true;
      });
    });
  }
}

function shiftPertPositionAndLaterRows_(positions, anchorPosition, rowsToAdd) {
  positions.forEach(position => {
    if (position === anchorPosition || position.rowOffset >= anchorPosition.rowOffset) {
      position.rowOffset += rowsToAdd;
    }
  });
}


function nudgePertRowsForFanClarity_(schedule, positions) {
  const nudgeCountById = new Map();
  const maxPasses = Math.max(1, schedule.length);

  for (let pass = 0; pass < maxPasses; pass++) {
    const crowdedConnection = findPertCrowdedFanConnection_(schedule, positions, nudgeCountById);
    if (!crowdedConnection) return;

    nudgePertLevelRowsFrom_(positions, crowdedConnection.position, PERT_ADAPTIVE_ROW_NUDGE);
    nudgeCountById.set(crowdedConnection.id, (nudgeCountById.get(crowdedConnection.id) || 0) + 1);
  }
}

function findPertCrowdedFanConnection_(schedule, positions, nudgeCountById) {
  for (let index = 0; index < schedule.length; index++) {
    const activity = schedule[index];
    const crowdedSuccessor = findPertCrowdedNeighborPosition_(activity.successors, positions, nudgeCountById);
    if (crowdedSuccessor) return crowdedSuccessor;

    const crowdedPredecessor = findPertCrowdedNeighborPosition_(activity.predecessors, positions, nudgeCountById);
    if (crowdedPredecessor) return crowdedPredecessor;
  }

  return null;
}

function findPertCrowdedNeighborPosition_(neighborIds, positions, nudgeCountById) {
  if (!neighborIds || neighborIds.length < 2) return null;

  const neighbors = neighborIds
    .map(id => ({ id, position: positions.get(id) }))
    .filter(neighbor => neighbor.position)
    .sort((a, b) => a.position.rowOffset - b.position.rowOffset);

  for (let index = 1; index < neighbors.length; index++) {
    const previous = neighbors[index - 1];
    const current = neighbors[index];
    const rowGap = current.position.rowOffset - previous.position.rowOffset;

    if (rowGap >= PERT_MIN_CONNECTED_NODE_ROW_DELTA) continue;
    if ((nudgeCountById.get(current.id) || 0) >= PERT_MAX_ADAPTIVE_ROW_NUDGES_PER_NODE) continue;

    return current;
  }

  return null;
}

function nudgePertLevelRowsFrom_(positions, anchorPosition, rowsToAdd) {
  positions.forEach(position => {
    if (position.band !== anchorPosition.band || position.renderedLevel !== anchorPosition.renderedLevel) return;
    if (position.rowOffset >= anchorPosition.rowOffset) position.rowOffset += rowsToAdd;
  });
}


function lowerPertLongSpanSourcesAwayFromDirectArrows_(schedule, positions) {
  const activityById = new Map(schedule.map(activity => [activity.id, activity]));

  for (let pass = 0; pass < PERT_MAX_ARROW_BOX_AVOIDANCE_PASSES; pass++) {
    const overlap = findPertLongSpanSourceDropOverlap_(schedule, activityById, positions);
    if (!overlap) return;

    nudgePertLevelRowsFrom_(positions, overlap.sourcePosition, PERT_LONG_SPAN_SOURCE_DROP_ROWS);
  }
}

function findPertLongSpanSourceDropOverlap_(schedule, activityById, positions) {
  for (let activityIndex = 0; activityIndex < schedule.length; activityIndex++) {
    const activity = schedule[activityIndex];
    const sourcePosition = positions.get(activity.id);
    if (!sourcePosition) continue;

    for (let successorIndex = 0; successorIndex < activity.successors.length; successorIndex++) {
      const successorId = activity.successors[successorIndex];
      const successor = activityById.get(successorId);
      const targetPosition = positions.get(successorId);
      if (!successor || !targetPosition) continue;

      const points = getPertArrowPixelConnectionPoints_(
        sourcePosition,
        targetPosition,
        successorIndex,
        activity.successors.length,
        successor.predecessors.indexOf(activity.id),
        successor.predecessors.length
      );

      applyPertArrowEndpointGap_(points.start, points.end, PERT_ARROW_IMAGE_NODE_GAP_PX);

      const blockingNode = findPertNodeBlockingDirectArrow_(positions, activity.id, successorId, points.start, points.end);
      if (!blockingNode) continue;

      const overlap = {
        sourceId: activity.id,
        targetId: successorId,
        sourcePosition,
        targetPosition,
        blockingNode,
      };

      if (shouldLowerPertLongSpanSource_(overlap)) return overlap;
    }
  }

  return null;
}

function shouldLowerPertLongSpanSource_(overlap) {
  if (overlap.sourceId === PERT_START_MILESTONE_ID || overlap.targetId === PERT_FINISH_MILESTONE_ID) return false;

  const renderedLevelSpan = Math.abs(overlap.targetPosition.renderedLevel - overlap.sourcePosition.renderedLevel);
  if (renderedLevelSpan < 2) return false;

  const blockingLevel = overlap.blockingNode.position.renderedLevel;
  const isBlockingNodeBetweenEndpoints = blockingLevel > Math.min(overlap.sourcePosition.renderedLevel, overlap.targetPosition.renderedLevel) &&
    blockingLevel < Math.max(overlap.sourcePosition.renderedLevel, overlap.targetPosition.renderedLevel);
  if (!isBlockingNodeBetweenEndpoints) return false;

  const sourceTargetRowDelta = Math.abs(overlap.targetPosition.rowOffset - overlap.sourcePosition.rowOffset);
  return sourceTargetRowDelta <= PERT_MIN_CONNECTED_NODE_ROW_DELTA;
}

function nudgePertRowsAwayFromDirectArrows_(schedule, positions) {
  const activityById = new Map(schedule.map(activity => [activity.id, activity]));

  for (let pass = 0; pass < PERT_MAX_ARROW_BOX_AVOIDANCE_PASSES; pass++) {
    const overlap = findPertDirectArrowBoxOverlap_(schedule, activityById, positions);
    if (!overlap) return;

    if (overlap.targetId === PERT_FINISH_MILESTONE_ID) {
      nudgePertLevelRowsFrom_(positions, overlap.sourcePosition, PERT_ADAPTIVE_ROW_NUDGE);
      continue;
    }

    if (shouldLiftPertSourceForDirectArrowOverlap_(overlap)) {
      liftPertPositionWithinLevel_(positions, overlap.sourcePosition, PERT_ADAPTIVE_ROW_NUDGE);
      continue;
    }

    const positionToMove = choosePertEndpointPositionToClearOverlap_(overlap);
    nudgePertLevelRowsFrom_(positions, positionToMove, PERT_ADAPTIVE_ROW_NUDGE);
  }
}

function shouldLiftPertSourceForDirectArrowOverlap_(overlap) {
  if (overlap.sourcePosition.rowOffset <= 0) return false;

  return overlap.targetPosition.level > overlap.sourcePosition.level;
}

function choosePertEndpointPositionToClearOverlap_(overlap) {
  const sourcePosition = overlap.sourcePosition;
  const targetPosition = overlap.targetPosition;
  const blockingPosition = overlap.blockingNode.position;
  const sourceDistance = Math.abs(sourcePosition.rowOffset - blockingPosition.rowOffset);
  const targetDistance = Math.abs(targetPosition.rowOffset - blockingPosition.rowOffset);

  if (sourcePosition.rowOffset > blockingPosition.rowOffset && targetPosition.rowOffset <= blockingPosition.rowOffset) {
    return sourcePosition;
  }

  if (targetPosition.rowOffset > blockingPosition.rowOffset && sourcePosition.rowOffset <= blockingPosition.rowOffset) {
    return targetPosition;
  }

  return sourceDistance <= targetDistance ? sourcePosition : targetPosition;
}


function nudgePertRowsAwayFromDirectArrowCrossings_(schedule, positions) {
  const activityById = new Map(schedule.map(activity => [activity.id, activity]));

  for (let pass = 0; pass < PERT_MAX_ARROW_CROSSING_AVOIDANCE_PASSES; pass++) {
    const crossing = findPertDirectArrowCrossing_(schedule, activityById, positions);
    if (!crossing) return;

    const positionToLift = choosePertEndpointPositionToLiftForCrossing_(crossing);
    liftPertPositionWithinLevel_(positions, positionToLift, PERT_ADAPTIVE_ROW_NUDGE);
  }
}

function findPertDirectArrowCrossing_(schedule, activityById, positions) {
  const segments = buildPertDirectArrowSegments_(schedule, activityById, positions);

  for (let firstIndex = 0; firstIndex < segments.length; firstIndex++) {
    const first = segments[firstIndex];

    for (let secondIndex = firstIndex + 1; secondIndex < segments.length; secondIndex++) {
      const second = segments[secondIndex];
      if (doPertArrowSegmentsShareEndpoint_(first, second)) continue;
      if (!doPertLineSegmentsIntersect_(first.start, first.end, second.start, second.end)) continue;

      return { first, second };
    }
  }

  return null;
}

function buildPertDirectArrowSegments_(schedule, activityById, positions) {
  const segments = [];

  schedule.forEach(activity => {
    const sourcePosition = positions.get(activity.id);
    if (!sourcePosition) return;

    activity.successors.forEach((successorId, successorIndex) => {
      const successor = activityById.get(successorId);
      const targetPosition = positions.get(successorId);
      if (!successor || !targetPosition) return;

      const points = getPertArrowPixelConnectionPoints_(
        sourcePosition,
        targetPosition,
        successorIndex,
        activity.successors.length,
        successor.predecessors.indexOf(activity.id),
        successor.predecessors.length
      );
      applyPertArrowEndpointGap_(points.start, points.end, PERT_ARROW_IMAGE_NODE_GAP_PX);

      segments.push({
        sourceId: activity.id,
        targetId: successorId,
        sourcePosition,
        targetPosition,
        start: points.start,
        end: points.end,
      });
    });
  });

  return segments;
}

function doPertArrowSegmentsShareEndpoint_(first, second) {
  return first.sourceId === second.sourceId ||
    first.sourceId === second.targetId ||
    first.targetId === second.sourceId ||
    first.targetId === second.targetId;
}

function choosePertEndpointPositionToLiftForCrossing_(crossing) {
  if (crossing.first.targetId === PERT_FINISH_MILESTONE_ID) return crossing.first.sourcePosition;
  if (crossing.second.targetId === PERT_FINISH_MILESTONE_ID) return crossing.second.sourcePosition;

  const candidates = [
    crossing.first.sourcePosition,
    crossing.first.targetPosition,
    crossing.second.sourcePosition,
    crossing.second.targetPosition,
  ];

  return candidates.reduce((lowestPosition, position) => {
    return position.rowOffset > lowestPosition.rowOffset ? position : lowestPosition;
  }, candidates[0]);
}

function liftPertPositionWithinLevel_(positions, anchorPosition, rowsToLift) {
  anchorPosition.rowOffset = Math.max(0, anchorPosition.rowOffset - rowsToLift);
}

function findPertDirectArrowBoxOverlap_(schedule, activityById, positions) {
  for (let activityIndex = 0; activityIndex < schedule.length; activityIndex++) {
    const activity = schedule[activityIndex];
    const sourcePosition = positions.get(activity.id);
    if (!sourcePosition) continue;

    for (let successorIndex = 0; successorIndex < activity.successors.length; successorIndex++) {
      const successorId = activity.successors[successorIndex];
      const successor = activityById.get(successorId);
      const targetPosition = positions.get(successorId);
      if (!successor || !targetPosition) continue;

      const points = getPertArrowPixelConnectionPoints_(
        sourcePosition,
        targetPosition,
        successorIndex,
        activity.successors.length,
        successor.predecessors.indexOf(activity.id),
        successor.predecessors.length
      );

      applyPertArrowEndpointGap_(points.start, points.end, PERT_ARROW_IMAGE_NODE_GAP_PX);

      const blockingNode = findPertNodeBlockingDirectArrow_(positions, activity.id, successorId, points.start, points.end);
      if (blockingNode) {
        return {
          sourceId: activity.id,
          targetId: successorId,
          sourcePosition,
          targetPosition,
          blockingNode,
        };
      }
    }
  }

  return null;
}

function findPertNodeBlockingDirectArrow_(positions, sourceId, targetId, startPoint, endPoint) {
  let blockingNode = null;

  positions.forEach((position, id) => {
    if (blockingNode || id === sourceId || id === targetId) return;

    const box = expandPertPixelBox_(getPertNodePixelBox_(position), PERT_ARROW_BOX_CLEARANCE_PX);
    if (doesPertLineIntersectBox_(startPoint, endPoint, box)) {
      blockingNode = { id, position };
    }
  });

  return blockingNode;
}

function expandPertPixelBox_(box, padding) {
  return {
    left: box.left - padding,
    top: box.top - padding,
    right: box.right + padding,
    bottom: box.bottom + padding,
  };
}

function doesPertLineIntersectBox_(startPoint, endPoint, box) {
  if (isPertPointInsideBox_(startPoint, box) || isPertPointInsideBox_(endPoint, box)) return true;

  const corners = [
    { x: box.left, y: box.top },
    { x: box.right, y: box.top },
    { x: box.right, y: box.bottom },
    { x: box.left, y: box.bottom },
  ];

  for (let index = 0; index < corners.length; index++) {
    const nextIndex = (index + 1) % corners.length;
    if (doPertLineSegmentsIntersect_(startPoint, endPoint, corners[index], corners[nextIndex])) return true;
  }

  return false;
}

function isPertPointInsideBox_(point, box) {
  return point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;
}

function doPertLineSegmentsIntersect_(a, b, c, d) {
  const direction1 = getPertLineDirection_(a, b, c);
  const direction2 = getPertLineDirection_(a, b, d);
  const direction3 = getPertLineDirection_(c, d, a);
  const direction4 = getPertLineDirection_(c, d, b);

  if (((direction1 > 0 && direction2 < 0) || (direction1 < 0 && direction2 > 0)) &&
      ((direction3 > 0 && direction4 < 0) || (direction3 < 0 && direction4 > 0))) {
    return true;
  }

  return direction1 === 0 && isPertPointOnLineSegment_(a, b, c) ||
    direction2 === 0 && isPertPointOnLineSegment_(a, b, d) ||
    direction3 === 0 && isPertPointOnLineSegment_(c, d, a) ||
    direction4 === 0 && isPertPointOnLineSegment_(c, d, b);
}

function getPertLineDirection_(a, b, c) {
  return (c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x);
}

function isPertPointOnLineSegment_(a, b, point) {
  return point.x >= Math.min(a.x, b.x) && point.x <= Math.max(a.x, b.x) &&
    point.y >= Math.min(a.y, b.y) && point.y <= Math.max(a.y, b.y);
}

function buildPertLevelMap_(schedule) {
  const byId = new Map(schedule.map(activity => [activity.id, activity]));
  const inDegreeById = new Map(schedule.map(activity => [activity.id, activity.predecessors.length]));
  const successorsById = new Map(schedule.map(activity => [activity.id, []]));
  const levelById = new Map();
  const queue = [];

  schedule.forEach(activity => {
    activity.predecessors.forEach(predecessorId => successorsById.get(predecessorId).push(activity.id));
    if (activity.predecessors.length === 0) {
      levelById.set(activity.id, 0);
      queue.push(activity);
    }
  });

  queue.sort(comparePertActivitiesBySourceOrder_);

  while (queue.length > 0) {
    const activity = queue.shift();
    const activityLevel = levelById.get(activity.id) || 0;

    successorsById.get(activity.id).forEach(successorId => {
      levelById.set(successorId, Math.max(levelById.get(successorId) || 0, activityLevel + 1));
      const nextInDegree = inDegreeById.get(successorId) - 1;
      inDegreeById.set(successorId, nextInDegree);

      if (nextInDegree === 0) {
        insertSortedActivity_(queue, byId.get(successorId), comparePertActivitiesBySourceOrder_);
      }
    });
  }

  return levelById;
}

function getPertRowBandHeight_(activitiesByLevel) {
  let tallestLevelHeight = PERT_NODE_ROW_SPACING + PERT_NODE_HEIGHT + PERT_ROW_BAND_SPACING;

  activitiesByLevel.forEach(activities => {
    const rowSpacing = getPertAdaptiveLevelRowSpacing_(activities);
    tallestLevelHeight = Math.max(tallestLevelHeight, Math.max(1, activities.length) * rowSpacing + PERT_NODE_HEIGHT + PERT_ROW_BAND_SPACING);
  });

  return tallestLevelHeight;
}

function getCenteredPertLevelOffsetRows_(activities, activitiesByLevel) {
  const targetLevelHeight = getPertRowBandHeight_(activitiesByLevel) - PERT_NODE_HEIGHT - PERT_ROW_BAND_SPACING;
  const currentLevelHeight = Math.max(1, activities.length) * getPertAdaptiveLevelRowSpacing_(activities);
  return Math.max(0, Math.floor((targetLevelHeight - currentLevelHeight) / 2));
}

function getPertAdaptiveLevelRowSpacing_(activities) {
  const activityCount = activities ? activities.length : 0;
  const maxDependencyCount = Math.max(0, ...(activities || []).map(activity => {
    return Math.max(activity.predecessors.length, activity.successors.length);
  }));
  const densitySteps = Math.floor(Math.max(0, activityCount - 1) / PERT_DENSE_LEVEL_ACTIVITY_BUCKET_SIZE);
  const dependencySteps = Math.floor(Math.max(0, maxDependencyCount - 1) / PERT_DENSE_LEVEL_DEPENDENCY_BUCKET_SIZE);

  return PERT_NODE_ROW_SPACING + (densitySteps + dependencySteps) * PERT_ADAPTIVE_DENSE_LEVEL_STEP;
}

function getMaxPertNodeRow_(positions) {
  let maxNodeRow = PERT_FIRST_NODE_ROW;
  positions.forEach(position => {
    maxNodeRow = Math.max(maxNodeRow, getPertNodeRow_(position));
  });
  return maxNodeRow;
}

function createPertLaneMap_(activitiesByLevel, maxLevel) {
  const laneById = new Map();
  for (let level = 0; level <= maxLevel; level++) {
    (activitiesByLevel.get(level) || []).forEach((activity, lane) => laneById.set(activity.id, lane));
  }
  return laneById;
}

function sortPertLevelByNeighborLanes_(activities, laneById, neighborKey) {
  if (!activities || activities.length < 2) return;

  activities.sort((a, b) => {
    const laneDelta = getPertNeighborLaneScore_(a, laneById, neighborKey) - getPertNeighborLaneScore_(b, laneById, neighborKey);
    if (laneDelta !== 0) return laneDelta;
    const spanDelta = getPertNeighborLaneSpan_(a, laneById, neighborKey) - getPertNeighborLaneSpan_(b, laneById, neighborKey);
    if (spanDelta !== 0) return spanDelta;
    return comparePertActivitiesBySourceOrder_(a, b);
  });
}

function getPertNeighborLaneScore_(activity, laneById, neighborKey) {
  const neighborLanes = activity[neighborKey]
    .map(id => laneById.get(id))
    .filter(lane => lane !== undefined)
    .sort((a, b) => a - b);

  if (neighborLanes.length === 0) return activity.sourceRow || 0;

  const middleIndex = Math.floor(neighborLanes.length / 2);
  const medianLane = neighborLanes.length % 2
    ? neighborLanes[middleIndex]
    : (neighborLanes[middleIndex - 1] + neighborLanes[middleIndex]) / 2;
  const averageLane = neighborLanes.reduce((sum, lane) => sum + lane, 0) / neighborLanes.length;

  return (medianLane + averageLane) / 2 + (activity.sourceRow || 0) * PERT_LAYOUT_SOURCE_ORDER_TIE_WEIGHT;
}

function getPertNeighborLaneSpan_(activity, laneById, neighborKey) {
  const neighborLanes = activity[neighborKey]
    .map(id => laneById.get(id))
    .filter(lane => lane !== undefined);

  if (neighborLanes.length < 2) return 0;
  return Math.max(...neighborLanes) - Math.min(...neighborLanes);
}

function comparePertActivitiesBySourceOrder_(a, b) {
  const sourceDelta = (a.sourceRow || 0) - (b.sourceRow || 0);
  if (sourceDelta !== 0) return sourceDelta;
  return String(a.id).localeCompare(String(b.id));
}

function renderPertNode_(pert, row, col, activity) {
  const nodeRange = pert.getRange(row, col, 3, 3);
  const background = activity.isPertMilestone ? '#eaf2f8' : activity.isCritical ? '#fce4d6' : '#ffffff';
  const fontColor = activity.isPertMilestone ? '#1f4e79' : '#000000';
  const borderColor = activity.isCritical ? '#c00000' : '#000000';
  breakApartOverlappingMergedRanges_(nodeRange);
  nodeRange
    .setValues([
      [activity.earlyStart, activity.duration, activity.earlyFinish],
      [activity.id, '', ''],
      [activity.lateStart, activity.slack, activity.lateFinish],
    ])
    .setWrap(true)
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('center')
    .setBackground(background)
    .setFontColor(fontColor)
    .setBorder(true, true, true, true, true, true, borderColor, SpreadsheetApp.BorderStyle.SOLID);

  const activityRange = pert.getRange(row + 1, col, 1, 3);
  breakApartOverlappingMergedRanges_(activityRange);
  activityRange
    .mergeAcross()
    .setValue(activity.id)
    .setFontWeight('bold')
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('center')
    .setBackground(background)
    .setFontColor(fontColor)
    .setBorder(true, true, true, true, null, null, borderColor, SpreadsheetApp.BorderStyle.SOLID);
}


function renderPertArrows_(pert, schedule, layout, rowsNeeded, columnsNeeded) {
  const arrowRoutes = buildPertArrowRoutes_(schedule, layout);
  if (arrowRoutes.length === 0) return false;

  const shouldUseImageArrows = shouldRenderPertImageArrows_(schedule, arrowRoutes);
  const compositeImageWasRendered = shouldUseImageArrows && renderPertCompositeArrowImage_(pert, arrowRoutes, layout.positions);

  arrowRoutes.forEach(route => {
    // Prefer a transparent over-grid PNG/SVG for every route. This is a real
    // drawing that can run diagonally across the sheet; do not also trace it
    // through spreadsheet cells, which would turn it into a boxy connector.
    if (!compositeImageWasRendered && shouldUseImageArrows) {
      renderPertImageArrow_(
        pert,
        route.sourcePosition,
        route.targetPosition,
        route.successorIndex,
        route.successorCount,
        route.incomingIndex,
        route.incomingCount,
        layout.positions,
        route.sourceId,
        route.targetId,
        route.color
      );
    }

    // Intentionally do not fall back to cell borders or text glyphs here.
    // Those connectors follow the spreadsheet grid instead of the actual
    // dependency path and cannot produce the requested drawn-arrow result.
  });

  return false;
}

function buildPertArrowRoutes_(schedule, layout) {
  const activityById = new Map(schedule.map(activity => [activity.id, activity]));
  const incomingRouteIndexByTarget = new Map();
  const arrowRoutes = [];

  schedule.forEach(activity => {
    const routeIndexByPredecessor = new Map();
    activity.predecessors.forEach((predecessorId, predecessorIndex) => {
      routeIndexByPredecessor.set(predecessorId, predecessorIndex);
    });
    incomingRouteIndexByTarget.set(activity.id, routeIndexByPredecessor);
  });

  schedule.forEach(activity => {
    const sourcePosition = layout.positions.get(activity.id);
    if (!sourcePosition) return;

    const successorCount = Math.max(1, activity.successors.length);
    activity.successors.forEach((successorId, successorIndex) => {
      const successor = activityById.get(successorId);
      const targetPosition = layout.positions.get(successorId);
      if (!successor || !targetPosition) return;

      const incomingIndexByPredecessor = incomingRouteIndexByTarget.get(successorId);
      arrowRoutes.push({
        sourceId: activity.id,
        targetId: successorId,
        sourcePosition,
        targetPosition,
        successorIndex,
        successorCount,
        incomingIndex: incomingIndexByPredecessor.get(activity.id) || 0,
        incomingCount: Math.max(1, successor.predecessors.length),
        color: getPertArrowColor_(activity, successor),
      });
    });
  });

  return arrowRoutes;
}

function getPertArrowColor_(sourceActivity, targetActivity) {
  return sourceActivity.isCritical && targetActivity.isCritical && sourceActivity.earlyFinish + 1 === targetActivity.earlyStart
    ? PERT_CRITICAL_ARROW_COLOR
    : PERT_ARROW_COLOR;
}

function shouldRenderPertImageArrows_(schedule, arrowRoutes) {
  // Connectors are always rendered as over-grid images. Unlike cell borders,
  // images preserve true diagonal lines and a directional arrowhead.
  return PERT_USE_IMAGE_ARROWS;
}


function renderPertArrowGrid_(pert, arrowGrid, rowsNeeded, columnsNeeded) {
  const displayGrid = createPertArrowDisplayGrid_(arrowGrid);
  const cellAddressesByGlyph = new Map();

  // Do not write a full rectangular range here: the title, description, and
  // node labels contain merged cells. Writing only connector cells preserves
  // those merged ranges while still providing a reliable arrow layer.
  displayGrid.forEach((row, rowIndex) => {
    row.forEach((glyph, columnIndex) => {
      if (!glyph) return;
      if (!cellAddressesByGlyph.has(glyph)) cellAddressesByGlyph.set(glyph, []);
      cellAddressesByGlyph.get(glyph).push(getPertA1CellAddress_(rowIndex + 1, columnIndex + 1));
    });
  });

  cellAddressesByGlyph.forEach((cellAddresses, glyph) => {
    pert.getRangeList(cellAddresses)
      .setValue(glyph)
      .setVerticalAlignment('middle')
      .setHorizontalAlignment('center')
      .setFontColor(PERT_ARROW_COLOR)
      .setFontSize(PERT_ARROW_FONT_SIZE)
      .setFontWeight('normal');
  });
  stylePertArrowGridConnectors_(pert, arrowGrid);
}

function getPertA1CellAddress_(row, column) {
  let columnLabel = '';
  let remainingColumn = column;
  while (remainingColumn > 0) {
    const remainder = (remainingColumn - 1) % 26;
    columnLabel = String.fromCharCode(65 + remainder) + columnLabel;
    remainingColumn = Math.floor((remainingColumn - 1) / 26);
  }
  return `${columnLabel}${row}`;
}

function createPertArrowDisplayGrid_(arrowGrid) {
  if (!PERT_USE_BORDER_ARROW_CONNECTORS) return arrowGrid;

  // Border-based fallback connectors are disabled so arrows remain visible as
  // actual arrow glyphs instead of looking like regular spreadsheet borders.
  return arrowGrid.map(row => row.map(glyph => {
    return PERT_ARROW_GRID_CONNECTOR_GLYPHS.has(glyph) ? '' : glyph;
  }));
}

function stylePertArrowGridConnectors_(pert, arrowGrid) {
  if (!PERT_USE_BORDER_ARROW_CONNECTORS) return;

  stylePertHorizontalArrowGridConnectors_(pert, arrowGrid);
  stylePertVerticalArrowGridConnectors_(pert, arrowGrid);
}

function stylePertHorizontalArrowGridConnectors_(pert, arrowGrid) {
  arrowGrid.forEach((row, rowIndex) => {
    let runStartCol = null;

    for (let colIndex = 0; colIndex <= row.length; colIndex++) {
      const glyph = colIndex < row.length ? row[colIndex] : '';
      const isHorizontalConnector = glyph === '━' || glyph === '┼';

      if (isHorizontalConnector && runStartCol === null) {
        runStartCol = colIndex + 1;
      }

      if ((!isHorizontalConnector || colIndex === row.length) && runStartCol !== null) {
        const endCol = colIndex;
        const connectorRange = pert.getRange(rowIndex + 1, runStartCol, 1, endCol - runStartCol + 1);
        connectorRange.setBorder(
          true,
          null,
          null,
          null,
          false,
          false,
          PERT_ARROW_COLOR,
          SpreadsheetApp.BorderStyle.SOLID
        );
        runStartCol = null;
      }
    }
  });
}

function stylePertVerticalArrowGridConnectors_(pert, arrowGrid) {
  if (arrowGrid.length === 0) return;

  const columnCount = arrowGrid[0].length;
  for (let colIndex = 0; colIndex < columnCount; colIndex++) {
    let runStartRow = null;

    for (let rowIndex = 0; rowIndex <= arrowGrid.length; rowIndex++) {
      const glyph = rowIndex < arrowGrid.length ? arrowGrid[rowIndex][colIndex] : '';
      const isVerticalConnector = glyph === '┃' || glyph === '┼';

      if (isVerticalConnector && runStartRow === null) {
        runStartRow = rowIndex + 1;
      }

      if ((!isVerticalConnector || rowIndex === arrowGrid.length) && runStartRow !== null) {
        const endRow = rowIndex;
        const connectorRange = pert.getRange(runStartRow, colIndex + 1, endRow - runStartRow + 1, 1);
        connectorRange.setBorder(
          null,
          true,
          null,
          null,
          false,
          false,
          PERT_ARROW_COLOR,
          SpreadsheetApp.BorderStyle.SOLID
        );
        runStartRow = null;
      }
    }
  }
}

function renderPertArrowGridInChunks_(pert, arrowGrid, rowsNeeded, columnsNeeded) {
  const chunkRows = Math.max(1, Math.floor(PERT_MAX_DIRECT_ARROW_RENDER_CELLS / columnsNeeded));

  for (let startRow = 1; startRow <= rowsNeeded; startRow += chunkRows) {
    const rowCount = Math.min(chunkRows, rowsNeeded - startRow + 1);
    const values = arrowGrid.slice(startRow - 1, startRow - 1 + rowCount);
    pert.getRange(startRow, 1, rowCount, columnsNeeded)
      .setValues(values)
      .setVerticalAlignment('middle')
      .setHorizontalAlignment('center')
      .setFontColor(PERT_ARROW_COLOR)
      .setFontSize(PERT_ARROW_FONT_SIZE)
      .setFontWeight('normal');
  }
}


function renderPertCompositeArrowImage_(pert, arrowRoutes, positions) {
  if (!PERT_USE_COMPOSITE_DRAWN_ARROW_IMAGE || arrowRoutes.length === 0) return false;

  const drawnRoutes = arrowRoutes
    .map(route => getPertDrawnArrowRoute_(route, positions))
    .filter(route => route && route.points.length >= 2);
  if (drawnRoutes.length === 0) return false;

  const routeBounds = drawnRoutes.reduce((bounds, route) => ({
    minX: Math.min(bounds.minX, route.bounds.minX),
    minY: Math.min(bounds.minY, route.bounds.minY),
    maxX: Math.max(bounds.maxX, route.bounds.maxX),
    maxY: Math.max(bounds.maxY, route.bounds.maxY),
  }), {
    minX: drawnRoutes[0].bounds.minX,
    minY: drawnRoutes[0].bounds.minY,
    maxX: drawnRoutes[0].bounds.maxX,
    maxY: drawnRoutes[0].bounds.maxY,
  });
  const minX = routeBounds.minX - PERT_ARROW_IMAGE_PADDING_PX;
  const minY = routeBounds.minY - PERT_ARROW_IMAGE_PADDING_PX;
  const maxX = routeBounds.maxX + PERT_ARROW_IMAGE_PADDING_PX;
  const maxY = routeBounds.maxY + PERT_ARROW_IMAGE_PADDING_PX;
  const imageWidth = Math.max(1, Math.ceil(maxX - minX));
  const imageHeight = Math.max(1, Math.ceil(maxY - minY));
  if (!canRenderPertArrowImage_(imageWidth, imageHeight)) return false;

  const localizedRoutes = drawnRoutes.map(route => ({
    color: route.color,
    points: route.points.map(point => ({
      x: point.x - minX,
      y: point.y - minY,
    })),
  }));
  const anchorCol = Math.max(1, Math.floor(minX / PERT_CELL_WIDTH_PX) + 1);
  const anchorRow = Math.max(1, Math.floor(minY / PERT_CELL_HEIGHT_PX) + 1);
  const xOffset = Math.max(0, Math.round(minX - (anchorCol - 1) * PERT_CELL_WIDTH_PX));
  const yOffset = Math.max(0, Math.round(minY - (anchorRow - 1) * PERT_CELL_HEIGHT_PX));

  try {
    pert.insertImage(createPertArrowRoutesSvgBlob_(imageWidth, imageHeight, localizedRoutes), anchorCol, anchorRow, xOffset, yOffset)
      .setAltTextTitle(PERT_ARROW_IMAGE_ALT_TEXT)
      .setWidth(imageWidth)
      .setHeight(imageHeight);
    return true;
  } catch (error) {
    return false;
  }
}

function getPertDrawnArrowRoute_(route, positions) {
  const connectionPoints = getPertArrowPixelConnectionPoints_(
    route.sourcePosition,
    route.targetPosition,
    route.successorIndex,
    route.successorCount,
    route.incomingIndex,
    route.incomingCount
  );
  const startPoint = connectionPoints.start;
  const endPoint = connectionPoints.end;
  applyPertArrowEndpointGaps_(startPoint, endPoint, PERT_ARROW_IMAGE_NODE_GAP_PX, PERT_ARROW_IMAGE_TARGET_GAP_PX);
  if (Math.round(startPoint.x) === Math.round(endPoint.x) && Math.round(startPoint.y) === Math.round(endPoint.y)) return null;

  const points = getPertPreferredPixelRoutePoints_(startPoint, endPoint, route.successorIndex, route.incomingIndex, positions, route.sourceId, route.targetId);
  return {
    color: route.color,
    points,
    bounds: getPertPixelRouteBounds_(points),
  };
}

function renderPertImageArrow_(pert, sourcePosition, targetPosition, successorIndex, successorCount, incomingIndex, incomingCount, positions, sourceId, targetId, arrowColor) {
  const connectionPoints = getPertArrowPixelConnectionPoints_(
    sourcePosition,
    targetPosition,
    successorIndex,
    successorCount,
    incomingIndex,
    incomingCount
  );
  const startPoint = connectionPoints.start;
  const endPoint = connectionPoints.end;
  applyPertArrowEndpointGaps_(startPoint, endPoint, PERT_ARROW_IMAGE_NODE_GAP_PX, PERT_ARROW_IMAGE_TARGET_GAP_PX);
  if (Math.round(startPoint.x) === Math.round(endPoint.x) && Math.round(startPoint.y) === Math.round(endPoint.y)) return false;

  const routePoints = getPertPreferredPixelRoutePoints_(startPoint, endPoint, successorIndex, incomingIndex, positions, sourceId, targetId);
  const routeBounds = getPertPixelRouteBounds_(routePoints);
  const minX = routeBounds.minX - PERT_ARROW_IMAGE_PADDING_PX;
  const minY = routeBounds.minY - PERT_ARROW_IMAGE_PADDING_PX;
  const maxX = routeBounds.maxX + PERT_ARROW_IMAGE_PADDING_PX;
  const maxY = routeBounds.maxY + PERT_ARROW_IMAGE_PADDING_PX;
  const imageWidth = Math.max(1, Math.ceil(maxX - minX));
  const imageHeight = Math.max(1, Math.ceil(maxY - minY));
  if (!canRenderPertArrowImage_(imageWidth, imageHeight)) return false;

  const localizedRoutePoints = routePoints.map(point => ({
    x: point.x - minX,
    y: point.y - minY,
  }));
  const anchorCol = Math.max(1, Math.floor(minX / PERT_CELL_WIDTH_PX) + 1);
  const anchorRow = Math.max(1, Math.floor(minY / PERT_CELL_HEIGHT_PX) + 1);
  const xOffset = Math.max(0, Math.round(minX - (anchorCol - 1) * PERT_CELL_WIDTH_PX));
  const yOffset = Math.max(0, Math.round(minY - (anchorRow - 1) * PERT_CELL_HEIGHT_PX));
  const blobFactories = [
    () => createPertArrowRoutePngBlob_(imageWidth, imageHeight, localizedRoutePoints, arrowColor),
    () => createPertArrowRouteSvgBlob_(imageWidth, imageHeight, localizedRoutePoints, arrowColor),
  ];

  for (let index = 0; index < blobFactories.length; index++) {
    try {
      pert.insertImage(blobFactories[index](), anchorCol, anchorRow, xOffset, yOffset)
        .setAltTextTitle(PERT_ARROW_IMAGE_ALT_TEXT)
        .setWidth(imageWidth)
        .setHeight(imageHeight);
      return true;
    } catch (error) {
      // Try the next over-the-grid image format before falling back to cells.
    }
  }

  return false;
}



function getPertPreferredPixelRoutePoints_(startPoint, endPoint, successorIndex, incomingIndex, positions, sourceId, targetId) {
  // Render every dependency as one continuous polyline. Prefer the shortest
  // straight/diagonal connector first; add bends only when a node blocks that
  // direct path, keeping the route clean and Microsoft Project/P6-like.
  const routeCandidates = buildPertContinuousPixelRouteCandidates_(
    startPoint,
    endPoint,
    successorIndex,
    incomingIndex
  );

  const clearRoutes = routeCandidates
    .map(route => compactPertPixelRoutePoints_(route))
    .filter(route => canUsePertPixelPolylineRoute_(route, positions, sourceId, targetId));

  if (clearRoutes.length > 0) {
    return getCleanestPertPixelRoute_(clearRoutes, positions, sourceId, targetId);
  }

  // Route through the shortest available orthogonal corridor when the simple
  // candidates are blocked. This keeps arrows out of node boxes without
  // changing dependency levels or the left-to-right schedule flow.
  const shortestClearRoute = getPertShortestObstacleAvoidingRoute_(startPoint, endPoint, positions, sourceId, targetId);
  if (shortestClearRoute) return shortestClearRoute;

  // This is only reached for a geometrically impossible layout. Preserve a
  // continuous arrow rather than dropping a dependency altogether.
  return [startPoint, endPoint];
}

function getPertShortestObstacleAvoidingRoute_(startPoint, endPoint, positions, sourceId, targetId) {
  if (!positions) return null;

  const obstacleBoxes = [];
  positions.forEach((position, id) => {
    if (id === sourceId || id === targetId) return;
    obstacleBoxes.push(expandPertPixelBox_(getPertNodePixelBox_(position), PERT_ARROW_BOX_CLEARANCE_PX));
  });
  if (obstacleBoxes.length === 0) return [startPoint, endPoint];

  // A rectilinear visibility grid made from node-box edges contains a shortest
  // Manhattan route around all rectangular node obstacles.
  const xCoordinates = [startPoint.x, endPoint.x];
  const yCoordinates = [startPoint.y, endPoint.y];
  obstacleBoxes.forEach(box => {
    xCoordinates.push(box.left - 1, box.right + 1);
    yCoordinates.push(box.top - 1, box.bottom + 1);
  });
  const xs = getPertUniqueSortedCoordinates_(xCoordinates);
  const ys = getPertUniqueSortedCoordinates_(yCoordinates);
  const points = [];
  const pointIndexByCoordinate = new Map();

  ys.forEach(y => xs.forEach(x => {
    const point = { x, y };
    if (obstacleBoxes.some(box => isPertPointInsideBox_(point, box))) return;
    const index = points.length;
    points.push(point);
    pointIndexByCoordinate.set(getPertPixelPointKey_(x, y), index);
  }));

  const startIndex = pointIndexByCoordinate.get(getPertPixelPointKey_(startPoint.x, startPoint.y));
  const endIndex = pointIndexByCoordinate.get(getPertPixelPointKey_(endPoint.x, endPoint.y));
  if (startIndex === undefined || endIndex === undefined) return null;

  const adjacency = points.map(() => []);
  points.forEach((point, index) => {
    const xIndex = xs.indexOf(point.x);
    const yIndex = ys.indexOf(point.y);
    [[xIndex - 1, yIndex], [xIndex + 1, yIndex], [xIndex, yIndex - 1], [xIndex, yIndex + 1]].forEach(([nextXIndex, nextYIndex]) => {
      if (nextXIndex < 0 || nextXIndex >= xs.length || nextYIndex < 0 || nextYIndex >= ys.length) return;
      const nextIndex = pointIndexByCoordinate.get(getPertPixelPointKey_(xs[nextXIndex], ys[nextYIndex]));
      if (nextIndex === undefined || !canUseDirectPertPixelRoute_(point, points[nextIndex], positions, sourceId, targetId)) return;
      adjacency[index].push(nextIndex);
    });
  });

  // Dijkstra state includes direction, preferring fewer bends only when the
  // distance is otherwise equal. That makes the generated shortest path clean.
  const distances = new Map();
  const previous = new Map();
  const pending = [{ index: startIndex, direction: '', distance: 0, bends: 0 }];
  distances.set(`${startIndex}:`, { distance: 0, bends: 0 });

  while (pending.length > 0) {
    pending.sort((a, b) => a.distance - b.distance || a.bends - b.bends);
    const current = pending.shift();
    const currentKey = `${current.index}:${current.direction}`;
    const known = distances.get(currentKey);
    if (!known || known.distance !== current.distance || known.bends !== current.bends) continue;
    if (current.index === endIndex) return reconstructPertShortestRoute_(points, previous, currentKey);

    adjacency[current.index].forEach(nextIndex => {
      const nextPoint = points[nextIndex];
      const currentPoint = points[current.index];
      const direction = nextPoint.x === currentPoint.x ? 'V' : 'H';
      const nextDistance = current.distance + Math.abs(nextPoint.x - currentPoint.x) + Math.abs(nextPoint.y - currentPoint.y);
      const nextBends = current.bends + (current.direction && current.direction !== direction ? 1 : 0);
      const nextKey = `${nextIndex}:${direction}`;
      const existing = distances.get(nextKey);
      if (existing && (existing.distance < nextDistance || (existing.distance === nextDistance && existing.bends <= nextBends))) return;
      distances.set(nextKey, { distance: nextDistance, bends: nextBends });
      previous.set(nextKey, currentKey);
      pending.push({ index: nextIndex, direction, distance: nextDistance, bends: nextBends });
    });
  }

  return null;
}

function getPertUniqueSortedCoordinates_(coordinates) {
  return Array.from(new Set(coordinates.map(value => Math.round(value * 100) / 100))).sort((a, b) => a - b);
}

function getPertPixelPointKey_(x, y) {
  return `${Math.round(x * 100) / 100}:${Math.round(y * 100) / 100}`;
}

function reconstructPertShortestRoute_(points, previous, endKey) {
  const route = [];
  let key = endKey;
  while (key) {
    const separator = key.indexOf(':');
    route.push(points[Number(key.slice(0, separator))]);
    key = previous.get(key);
  }
  return compactPertPixelRoutePoints_(route.reverse());
}

function getCleanestPertPixelRoute_(routes, positions, sourceId, targetId) {
  return routes.reduce((cleanestRoute, route) => {
    if (!cleanestRoute) return route;

    const routeScore = getPertPixelRouteCleanlinessScore_(route, positions, sourceId, targetId);
    const cleanestRouteScore = getPertPixelRouteCleanlinessScore_(cleanestRoute, positions, sourceId, targetId);
    if (routeScore < cleanestRouteScore) return route;
    if (routeScore > cleanestRouteScore) return cleanestRoute;

    return route.length < cleanestRoute.length ? route : cleanestRoute;
  }, null);
}

function getPertPixelRouteCleanlinessScore_(points, positions, sourceId, targetId) {
  return getPertPixelRouteLength_(points) +
    getPertPixelRouteBendCount_(points) * PERT_ARROW_ROUTE_BEND_PENALTY_PX +
    getPertPixelRouteNodeProximityScore_(points, positions, sourceId, targetId) * PERT_ARROW_ROUTE_NODE_PROXIMITY_WEIGHT +
    getPertPixelRouteSelfCrossingCount_(points) * PERT_ARROW_ROUTE_CROSSING_PENALTY_PX;
}

function getPertPixelRouteBendCount_(points) {
  return points.reduce((bendCount, point, index) => {
    if (index === 0 || index === points.length - 1) return bendCount;
    return arePertPixelPointsCollinear_(points[index - 1], point, points[index + 1]) ? bendCount : bendCount + 1;
  }, 0);
}

function getPertPixelRouteNodeProximityScore_(points, positions, sourceId, targetId) {
  if (!positions) return 0;

  let proximityScore = 0;
  positions.forEach((position, id) => {
    if (id === sourceId || id === targetId) return;

    const box = expandPertPixelBox_(getPertNodePixelBox_(position), PERT_ARROW_BOX_CLEARANCE_PX);
    for (let index = 1; index < points.length; index++) {
      proximityScore += getPertLineBoxProximityScore_(points[index - 1], points[index], box);
    }
  });

  return proximityScore;
}

function getPertLineBoxProximityScore_(startPoint, endPoint, box) {
  const segmentLength = Math.max(1, Math.hypot(endPoint.x - startPoint.x, endPoint.y - startPoint.y));
  const sampleCount = Math.max(1, Math.ceil(segmentLength / PERT_ARROW_ROUTE_PROXIMITY_SAMPLE_STEP_PX));
  let score = 0;

  for (let sampleIndex = 0; sampleIndex <= sampleCount; sampleIndex++) {
    const t = sampleIndex / sampleCount;
    const samplePoint = {
      x: startPoint.x + (endPoint.x - startPoint.x) * t,
      y: startPoint.y + (endPoint.y - startPoint.y) * t,
    };
    const distance = getPertPointBoxDistance_(samplePoint, box);
    score += 1 / Math.max(1, distance);
  }

  return score * segmentLength;
}

function getPertPointBoxDistance_(point, box) {
  const dx = Math.max(box.left - point.x, 0, point.x - box.right);
  const dy = Math.max(box.top - point.y, 0, point.y - box.bottom);
  return Math.hypot(dx, dy);
}

function getPertPixelRouteSelfCrossingCount_(points) {
  let crossingCount = 0;

  for (let firstIndex = 1; firstIndex < points.length; firstIndex++) {
    for (let secondIndex = firstIndex + 2; secondIndex < points.length; secondIndex++) {
      if (firstIndex === 1 && secondIndex === points.length - 1) continue;
      if (doPertLineSegmentsIntersect_(points[firstIndex - 1], points[firstIndex], points[secondIndex - 1], points[secondIndex])) crossingCount++;
    }
  }

  return crossingCount;
}

function getPertPixelRouteLength_(points) {
  return points.reduce((totalLength, point, index) => {
    if (index === 0) return totalLength;

    const previous = points[index - 1];
    return totalLength + Math.hypot(point.x - previous.x, point.y - previous.y);
  }, 0);
}

function buildPertContinuousPixelRouteCandidates_(startPoint, endPoint, successorIndex, incomingIndex) {
  const horizontalDistance = endPoint.x - startPoint.x;
  const verticalDistance = endPoint.y - startPoint.y;
  const minX = Math.min(startPoint.x, endPoint.x);
  const maxX = Math.max(startPoint.x, endPoint.x);
  const routeOffset = Math.max(-2, Math.min(2, (successorIndex || 0) - (incomingIndex || 0))) * PERT_CELL_WIDTH_PX / 6;
  const midpointX = minX + (maxX - minX) / 2 + routeOffset;
  const stemX = startPoint.x + Math.max(
    PERT_ARROW_IMAGE_NODE_GAP_PX,
    Math.min(PERT_CELL_WIDTH_PX * 0.75, Math.abs(horizontalDistance) / 3)
  ) * (horizontalDistance < 0 ? -1 : 1);
  const nearTargetX = endPoint.x - Math.max(
    PERT_ARROW_IMAGE_TARGET_GAP_PX,
    Math.min(PERT_CELL_WIDTH_PX * 0.75, Math.abs(horizontalDistance) / 3)
  ) * (horizontalDistance < 0 ? -1 : 1);

  const candidates = [
    [startPoint, endPoint],
  ];

  if (Math.abs(horizontalDistance) > PERT_ARROW_IMAGE_NODE_GAP_PX && Math.abs(verticalDistance) > 1) {
    candidates.push(
      [startPoint, { x: stemX, y: startPoint.y }, endPoint],
      [startPoint, { x: nearTargetX, y: endPoint.y }, endPoint],
      [startPoint, { x: midpointX, y: startPoint.y }, { x: midpointX, y: endPoint.y }, endPoint]
    );
  }

  getPertOrthogonalPixelRouteRowCandidates_(startPoint, endPoint).forEach(routeY => {
    candidates.push([
      startPoint,
      { x: stemX, y: startPoint.y },
      { x: stemX, y: routeY },
      { x: nearTargetX, y: routeY },
      { x: nearTargetX, y: endPoint.y },
      endPoint,
    ]);
  });

  return candidates;
}

function getPertNodeAvoidingOrthogonalPixelRoutePoints_(startPoint, endPoint, successorIndex, incomingIndex, positions, sourceId, targetId) {
  const bendX = getPertOrthogonalPixelBendX_(startPoint, endPoint, successorIndex, incomingIndex);
  const routeRows = getPertOrthogonalPixelRouteRowCandidates_(startPoint, endPoint);

  for (let index = 0; index < routeRows.length; index++) {
    const routeY = routeRows[index];
    const routePoints = [
      startPoint,
      { x: bendX, y: startPoint.y },
      { x: bendX, y: routeY },
      { x: endPoint.x, y: routeY },
      endPoint,
    ];

    if (canUsePertPixelPolylineRoute_(routePoints, positions, sourceId, targetId)) return compactPertPixelRoutePoints_(routePoints);
  }

  return compactPertPixelRoutePoints_([
    startPoint,
    { x: bendX, y: startPoint.y },
    { x: bendX, y: endPoint.y },
    endPoint,
  ]);
}

function getPertOrthogonalPixelBendX_(startPoint, endPoint, successorIndex, incomingIndex) {
  const minX = Math.min(startPoint.x, endPoint.x);
  const maxX = Math.max(startPoint.x, endPoint.x);
  const horizontalDistance = maxX - minX;
  const routeOffset = Math.max(-2, Math.min(2, (successorIndex || 0) - (incomingIndex || 0))) * PERT_CELL_WIDTH_PX / 5;
  const centeredBendX = minX + horizontalDistance / 2 + routeOffset;
  const clearance = Math.min(PERT_CELL_WIDTH_PX, Math.max(PERT_ARROW_IMAGE_NODE_GAP_PX, horizontalDistance / 4));

  return Math.max(minX + clearance, Math.min(maxX - clearance, centeredBendX));
}

function getPertOrthogonalPixelRouteRowCandidates_(startPoint, endPoint) {
  const topY = Math.min(startPoint.y, endPoint.y);
  const bottomY = Math.max(startPoint.y, endPoint.y);
  const midY = (startPoint.y + endPoint.y) / 2;
  const candidates = [midY];

  for (let attempt = 1; attempt <= PERT_MAX_ORTHOGONAL_ROUTE_ROW_ATTEMPTS; attempt++) {
    const offset = PERT_ORTHOGONAL_ROUTE_ROW_CLEARANCE_PX + attempt * PERT_ORTHOGONAL_ROUTE_ROW_STEP_PX;
    candidates.push(topY - offset, bottomY + offset);
  }

  return candidates.map(routeY => Math.max(PERT_CELL_HEIGHT_PX / 2, routeY));
}

function canUsePertPixelPolylineRoute_(points, positions, sourceId, targetId) {
  for (let index = 1; index < points.length; index++) {
    if (!canUseDirectPertPixelRoute_(points[index - 1], points[index], positions, sourceId, targetId)) return false;
  }

  return true;
}

function compactPertPixelRoutePoints_(points) {
  const uniquePoints = points.filter((point, index) => {
    if (index === 0) return true;
    const previous = points[index - 1];
    return Math.round(point.x) !== Math.round(previous.x) || Math.round(point.y) !== Math.round(previous.y);
  });

  return uniquePoints.filter((point, index) => {
    if (index === 0 || index === uniquePoints.length - 1) return true;

    const previous = uniquePoints[index - 1];
    const next = uniquePoints[index + 1];
    return !arePertPixelPointsCollinear_(previous, point, next);
  });
}

function arePertPixelPointsCollinear_(first, middle, last) {
  const crossProduct = (middle.x - first.x) * (last.y - middle.y) -
    (middle.y - first.y) * (last.x - middle.x);

  return Math.abs(crossProduct) < 0.01;
}

function canUseDirectPertPixelRoute_(startPoint, endPoint, positions, sourceId, targetId) {
  if (!positions) return true;

  let isClear = true;
  positions.forEach((position, id) => {
    if (!isClear || id === sourceId || id === targetId) return;

    const box = expandPertPixelBox_(getPertNodePixelBox_(position), PERT_ARROW_BOX_CLEARANCE_PX);
    if (doesPertLineIntersectBox_(startPoint, endPoint, box)) isClear = false;
  });

  return isClear;
}

function getPertOrthogonalPixelRoutePoints_(startPoint, endPoint, successorIndex, incomingIndex) {
  const horizontalDistance = endPoint.x - startPoint.x;
  if (Math.abs(endPoint.y - startPoint.y) < 1 || Math.abs(horizontalDistance) < 1) {
    return [startPoint, endPoint];
  }

  const routeOffset = Math.max(-2, Math.min(2, (successorIndex || 0) - (incomingIndex || 0))) * PERT_CELL_WIDTH_PX / 6;
  const bendX = startPoint.x + horizontalDistance / 2 + routeOffset;

  return [
    startPoint,
    { x: bendX, y: startPoint.y },
    { x: bendX, y: endPoint.y },
    endPoint,
  ];
}

function getPertPixelRouteBounds_(points) {
  return points.reduce((bounds, point) => ({
    minX: Math.min(bounds.minX, point.x),
    minY: Math.min(bounds.minY, point.y),
    maxX: Math.max(bounds.maxX, point.x),
    maxY: Math.max(bounds.maxY, point.y),
  }), {
    minX: points[0].x,
    minY: points[0].y,
    maxX: points[0].x,
    maxY: points[0].y,
  });
}

function canRenderPertArrowImage_(width, height) {
  const pixelCount = width * height;
  const estimatedPngBytes = 33 + 12 * 3 + 6 + height * (1 + width * 4);
  return pixelCount <= PERT_MAX_ARROW_IMAGE_PIXELS && estimatedPngBytes <= PERT_MAX_ARROW_IMAGE_BYTES;
}

function createPertArrowPngBlob_(width, height, startX, startY, endX, endY, arrowColor) {
  return createPertArrowRoutePngBlob_(width, height, [
    { x: startX, y: startY },
    { x: endX, y: endY },
  ], arrowColor);
}

function createPertArrowRoutePngBlob_(width, height, points, arrowColor) {
  const rgba = createTransparentRgbaBuffer_(width, height);
  const arrowRgb = parsePertHexColor_(arrowColor || PERT_ARROW_COLOR);

  for (let index = 1; index < points.length; index++) {
    drawPertPngLine_(
      rgba,
      width,
      height,
      points[index - 1].x,
      points[index - 1].y,
      points[index].x,
      points[index].y,
      PERT_ARROW_IMAGE_STROKE_WIDTH,
      arrowRgb
    );
  }

  const arrowStartPoint = points[Math.max(0, points.length - 2)];
  const arrowEndPoint = points[points.length - 1];
  drawPertPngArrowHead_(
    rgba,
    width,
    height,
    arrowStartPoint.x,
    arrowStartPoint.y,
    arrowEndPoint.x,
    arrowEndPoint.y,
    PERT_ARROW_IMAGE_HEAD_LENGTH,
    PERT_ARROW_IMAGE_HEAD_HALF_WIDTH,
    arrowRgb
  );

  return Utilities.newBlob(createPngBytes_(width, height, rgba), 'image/png', PERT_ARROW_IMAGE_FILE_NAME);
}

function createTransparentRgbaBuffer_(width, height) {
  const pixelBytes = width * height * 4;
  if (typeof Uint8Array !== 'undefined') return new Uint8Array(pixelBytes);
  return Array.from({ length: pixelBytes }, () => 0);
}

function drawPertPngLine_(rgba, width, height, startX, startY, endX, endY, thickness, arrowRgb) {
  const halfThickness = Math.max(0.5, thickness / 2);
  const minX = Math.max(0, Math.floor(Math.min(startX, endX) - halfThickness));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(startX, endX) + halfThickness));
  const minY = Math.max(0, Math.floor(Math.min(startY, endY) - halfThickness));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(startY, endY) + halfThickness));
  const radiusSquared = halfThickness * halfThickness;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (getSquaredDistanceToPertLineSegment_(x + 0.5, y + 0.5, startX, startY, endX, endY) <= radiusSquared) {
        setPertPngPixel_(rgba, width, height, x, y, arrowRgb);
      }
    }
  }
}

function getSquaredDistanceToPertLineSegment_(pointX, pointY, startX, startY, endX, endY) {
  const dx = endX - startX;
  const dy = endY - startY;
  const lengthSquared = dx * dx + dy * dy;

  if (lengthSquared === 0) {
    const singlePointDx = pointX - startX;
    const singlePointDy = pointY - startY;
    return singlePointDx * singlePointDx + singlePointDy * singlePointDy;
  }

  const projection = Math.max(0, Math.min(1, ((pointX - startX) * dx + (pointY - startY) * dy) / lengthSquared));
  const closestX = startX + projection * dx;
  const closestY = startY + projection * dy;
  const distanceX = pointX - closestX;
  const distanceY = pointY - closestY;

  return distanceX * distanceX + distanceY * distanceY;
}

function drawPertPngArrowHead_(rgba, width, height, startX, startY, endX, endY, length, halfWidth, arrowRgb) {
  const angle = Math.atan2(endY - startY, endX - startX);
  const baseX = endX - Math.cos(angle) * length;
  const baseY = endY - Math.sin(angle) * length;
  const normalX = -Math.sin(angle);
  const normalY = Math.cos(angle);
  const points = [
    { x: endX, y: endY },
    { x: baseX + normalX * halfWidth, y: baseY + normalY * halfWidth },
    { x: baseX - normalX * halfWidth, y: baseY - normalY * halfWidth },
  ];

  fillPertPngTriangle_(rgba, width, height, points, arrowRgb);
}

function fillPertPngTriangle_(rgba, width, height, points, arrowRgb) {
  const minX = Math.max(0, Math.floor(Math.min(points[0].x, points[1].x, points[2].x)));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(points[0].x, points[1].x, points[2].x)));
  const minY = Math.max(0, Math.floor(Math.min(points[0].y, points[1].y, points[2].y)));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(points[0].y, points[1].y, points[2].y)));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (isPointInPertTriangle_(x + 0.5, y + 0.5, points)) {
        setPertPngPixel_(rgba, width, height, x, y, arrowRgb);
      }
    }
  }
}

function isPointInPertTriangle_(x, y, points) {
  const area = getPertTriangleSignedArea_(points[0], points[1], points[2]);
  const area1 = getPertTriangleSignedArea_({ x, y }, points[1], points[2]);
  const area2 = getPertTriangleSignedArea_(points[0], { x, y }, points[2]);
  const area3 = getPertTriangleSignedArea_(points[0], points[1], { x, y });
  const hasNegative = area1 < 0 || area2 < 0 || area3 < 0;
  const hasPositive = area1 > 0 || area2 > 0 || area3 > 0;

  return area < 0 ? !hasPositive : !hasNegative;
}

function getPertTriangleSignedArea_(a, b, c) {
  return (a.x - c.x) * (b.y - c.y) - (b.x - c.x) * (a.y - c.y);
}

function parsePertHexColor_(hexColor) {
  const match = String(hexColor || '').match(/^#?([0-9a-f]{6})$/i);
  const hex = match ? match[1] : '000000';
  return {
    red: parseInt(hex.slice(0, 2), 16),
    green: parseInt(hex.slice(2, 4), 16),
    blue: parseInt(hex.slice(4, 6), 16),
  };
}

function drawPertPngCircle_(rgba, width, height, centerX, centerY, radius) {
  const minX = Math.max(0, Math.floor(centerX - radius));
  const maxX = Math.min(width - 1, Math.ceil(centerX + radius));
  const minY = Math.max(0, Math.floor(centerY - radius));
  const maxY = Math.min(height - 1, Math.ceil(centerY + radius));
  const radiusSquared = radius * radius;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x + 0.5 - centerX;
      const dy = y + 0.5 - centerY;
      if (dx * dx + dy * dy <= radiusSquared) {
        setPertPngPixel_(rgba, width, height, x, y);
      }
    }
  }
}

function setPertPngPixel_(rgba, width, height, x, y, arrowRgb) {
  if (x < 0 || x >= width || y < 0 || y >= height) return;

  arrowRgb = arrowRgb || parsePertHexColor_(PERT_ARROW_COLOR);
  const offset = (y * width + x) * 4;
  rgba[offset] = arrowRgb.red;
  rgba[offset + 1] = arrowRgb.green;
  rgba[offset + 2] = arrowRgb.blue;
  rgba[offset + 3] = 255;
}

function createPngBytes_(width, height, rgba) {
  const rawRows = [];
  for (let y = 0; y < height; y++) {
    rawRows.push(0);
    const rowOffset = y * width * 4;
    for (let x = 0; x < width * 4; x++) {
      rawRows.push(rgba[rowOffset + x]);
    }
  }

  const unsignedBytes = []
    .concat([137, 80, 78, 71, 13, 10, 26, 10])
    .concat(createPngChunk_('IHDR', uint32Bytes_(width).concat(uint32Bytes_(height), [8, 6, 0, 0, 0])))
    .concat(createPngChunk_('IDAT', createZlibStoredBlock_(rawRows)))
    .concat(createPngChunk_('IEND', []));

  return toAppsScriptSignedBytes_(unsignedBytes);
}

function toAppsScriptSignedBytes_(bytes) {
  return bytes.map(byte => {
    const normalizedByte = byte & 0xff;
    return normalizedByte > 127 ? normalizedByte - 256 : normalizedByte;
  });
}

function createPngChunk_(type, data) {
  const typeBytes = type.split('').map(char => char.charCodeAt(0));
  const crc = crc32Bytes_(typeBytes.concat(data));

  return uint32Bytes_(data.length).concat(typeBytes, data, uint32Bytes_(crc));
}

function createZlibStoredBlock_(data) {
  const chunks = [0x78, 0x01];
  for (let offset = 0; offset < data.length; offset += 65535) {
    const block = data.slice(offset, offset + 65535);
    const isFinalBlock = offset + block.length >= data.length;
    const length = block.length;
    chunks.push(isFinalBlock ? 1 : 0, length & 0xff, (length >> 8) & 0xff, (~length) & 0xff, ((~length) >> 8) & 0xff);
    chunks.push.apply(chunks, block);
  }

  return chunks.concat(uint32Bytes_(adler32_(data)));
}

function uint32Bytes_(value) {
  const unsignedValue = value >>> 0;
  return [
    (unsignedValue >>> 24) & 0xff,
    (unsignedValue >>> 16) & 0xff,
    (unsignedValue >>> 8) & 0xff,
    unsignedValue & 0xff,
  ];
}

function adler32_(bytes) {
  let a = 1;
  let b = 0;

  bytes.forEach(byte => {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  });

  return ((b << 16) | a) >>> 0;
}

function crc32Bytes_(bytes) {
  let crc = 0xffffffff;

  bytes.forEach(byte => {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  });

  return (crc ^ 0xffffffff) >>> 0;
}

function getPertArrowPixelStartPoint_(sourcePosition, successorIndex, successorCount) {
  const row = getPertNodeRow_(sourcePosition);
  const col = getPertNodeColumn_(sourcePosition);
  const outgoingRow = getPertOutgoingArrowRow_(row, successorIndex || 0, successorCount || 1);
  return {
    x: (col - 1 + PERT_NODE_WIDTH) * PERT_CELL_WIDTH_PX,
    y: (outgoingRow - 0.5) * PERT_CELL_HEIGHT_PX,
  };
}

function getPertOutgoingArrowRow_(sourceRow, successorIndex, successorCount) {
  return getPertDistributedNodeEdgeRow_(sourceRow, successorIndex, successorCount);
}

function getPertArrowPixelEndPoint_(targetPosition, incomingIndex, incomingCount) {
  const row = getPertNodeRow_(targetPosition);
  const col = getPertNodeColumn_(targetPosition);
  const incomingRow = getPertIncomingArrowRow_(row, incomingIndex, incomingCount);
  return {
    x: (col - 1) * PERT_CELL_WIDTH_PX,
    y: (incomingRow - 0.5) * PERT_CELL_HEIGHT_PX,
  };
}

function getPertArrowPixelConnectionPoints_(sourcePosition, targetPosition, successorIndex, successorCount, incomingIndex, incomingCount) {
  const sourceBox = getPertNodePixelBox_(sourcePosition);
  const targetBox = getPertNodePixelBox_(targetPosition);
  const sourceCenter = getPertNodePixelCenter_(sourceBox);
  const targetCenter = getPertNodePixelCenter_(targetBox);
  const sourceRouteIndex = successorIndex || 0;
  const sourceRouteCount = Math.max(1, successorCount || 1);
  const targetRouteIndex = incomingIndex || 0;
  const targetRouteCount = Math.max(1, incomingCount || 1);

  const horizontalDistance = targetCenter.x - sourceCenter.x;
  const verticalDistance = targetCenter.y - sourceCenter.y;

  // Use the edge facing the destination. The old implementation always used
  // left/right ports, which made a dependency between vertically aligned
  // nodes double back through the node boxes. Choosing top/bottom ports for a
  // vertical route gives the image renderer a real vertical arrow; side ports
  // retain the usual horizontal and diagonal PERT arrows. Ports are still
  // distributed to keep fan-in and fan-out from stacking on one pixel.
  if (Math.abs(horizontalDistance) < 1 && Math.abs(verticalDistance) >= 1) {
    return verticalDistance > 0
      ? {
        start: getPertPixelPointOnHorizontalEdge_(sourceBox, 'bottom', sourceRouteIndex, sourceRouteCount),
        end: getPertPixelPointOnHorizontalEdge_(targetBox, 'top', targetRouteIndex, targetRouteCount),
      }
      : {
        start: getPertPixelPointOnHorizontalEdge_(sourceBox, 'top', sourceRouteIndex, sourceRouteCount),
        end: getPertPixelPointOnHorizontalEdge_(targetBox, 'bottom', targetRouteIndex, targetRouteCount),
      };
  }

  return horizontalDistance >= 0
    ? {
      start: getPertPixelPointOnVerticalEdge_(sourceBox, 'right', sourceRouteIndex, sourceRouteCount),
      end: getPertPixelPointOnVerticalEdge_(targetBox, 'left', targetRouteIndex, targetRouteCount),
    }
    : {
      start: getPertPixelPointOnVerticalEdge_(sourceBox, 'left', sourceRouteIndex, sourceRouteCount),
      end: getPertPixelPointOnVerticalEdge_(targetBox, 'right', targetRouteIndex, targetRouteCount),
    };
}

function getPertNodePixelBox_(position) {
  const row = getPertNodeRow_(position);
  const col = getPertNodeColumn_(position);
  return {
    left: (col - 1) * PERT_CELL_WIDTH_PX,
    top: (row - 1) * PERT_CELL_HEIGHT_PX,
    right: (col - 1 + PERT_NODE_WIDTH) * PERT_CELL_WIDTH_PX,
    bottom: (row - 1 + PERT_NODE_HEIGHT) * PERT_CELL_HEIGHT_PX,
  };
}

function getPertNodePixelCenter_(box) {
  return {
    x: (box.left + box.right) / 2,
    y: (box.top + box.bottom) / 2,
  };
}

function getPertPixelPointOnVerticalEdge_(box, edge, routeIndex, routeCount) {
  return {
    x: edge === 'right' ? box.right : box.left,
    y: getPertDistributedPixelCoordinate_(box.top, box.bottom, routeIndex, routeCount),
  };
}

function getPertPixelPointOnVerticalEdgeCenter_(box, edge) {
  return {
    x: edge === 'right' ? box.right : box.left,
    y: (box.top + box.bottom) / 2,
  };
}

function getPertPixelPointOnHorizontalEdge_(box, edge, routeIndex, routeCount) {
  return {
    x: getPertDistributedPixelCoordinate_(box.left, box.right, routeIndex, routeCount),
    y: edge === 'bottom' ? box.bottom : box.top,
  };
}

function getPertPixelPointOnHorizontalEdgeCenter_(box, edge) {
  return {
    x: (box.left + box.right) / 2,
    y: edge === 'bottom' ? box.bottom : box.top,
  };
}

function getPertDistributedPixelCoordinate_(start, end, routeIndex, routeCount) {
  const count = Math.max(1, routeCount || 1);
  const index = Math.max(0, Math.min(count - 1, routeIndex || 0));
  if (count === 1) return (start + end) / 2;

  const padding = Math.max(8, Math.min(18, (end - start) / 5));
  return start + padding + (end - start - padding * 2) * index / (count - 1);
}

function applyPertArrowEndpointGap_(startPoint, endPoint, gap) {
  applyPertArrowEndpointGaps_(startPoint, endPoint, gap, gap);
}

function applyPertArrowEndpointGaps_(startPoint, endPoint, startGap, endGap) {
  const dx = endPoint.x - startPoint.x;
  const dy = endPoint.y - startPoint.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  const totalGap = Math.max(0, startGap || 0) + Math.max(0, endGap || 0);
  if (!distance || distance <= totalGap) return;

  const unitX = dx / distance;
  const unitY = dy / distance;
  startPoint.x += unitX * Math.max(0, startGap || 0);
  startPoint.y += unitY * Math.max(0, startGap || 0);
  endPoint.x -= unitX * Math.max(0, endGap || 0);
  endPoint.y -= unitY * Math.max(0, endGap || 0);
}


function createPertArrowRoutesSvgBlob_(width, height, routes) {
  return Utilities.newBlob(
    createPertArrowRoutesSvg_(width, height, routes),
    'image/svg+xml',
    PERT_ARROW_SVG_IMAGE_FILE_NAME
  );
}

function createPertArrowRoutesSvg_(width, height, routes) {
  const safeWidth = Math.max(1, Math.ceil(width));
  const safeHeight = Math.max(1, Math.ceil(height));
  const polylines = routes.map(route => {
    const color = route.color || PERT_ARROW_COLOR;
    const pointList = route.points.map(point => `${formatPertSvgNumber_(point.x)},${formatPertSvgNumber_(point.y)}`).join(' ');
    return `<polyline points="${pointList}" fill="none" stroke="${color}" stroke-width="${PERT_ARROW_IMAGE_STROKE_WIDTH}" stroke-linecap="round" stroke-linejoin="round"/>${createPertSvgArrowHead_(route.points, color)}`;
  });

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${safeWidth}" height="${safeHeight}" viewBox="0 0 ${safeWidth} ${safeHeight}">`,
    polylines.join(''),
    '</svg>',
  ].join('');
}

function createPertSvgArrowHead_(points, arrowColor) {
  if (!points || points.length < 2) return '';

  const arrowStartPoint = points[Math.max(0, points.length - 2)];
  const arrowEndPoint = points[points.length - 1];
  const angle = Math.atan2(arrowEndPoint.y - arrowStartPoint.y, arrowEndPoint.x - arrowStartPoint.x);
  const baseX = arrowEndPoint.x - Math.cos(angle) * PERT_ARROW_IMAGE_HEAD_LENGTH;
  const baseY = arrowEndPoint.y - Math.sin(angle) * PERT_ARROW_IMAGE_HEAD_LENGTH;
  const normalX = -Math.sin(angle);
  const normalY = Math.cos(angle);
  const arrowHeadPoints = [
    arrowEndPoint,
    { x: baseX + normalX * PERT_ARROW_IMAGE_HEAD_HALF_WIDTH, y: baseY + normalY * PERT_ARROW_IMAGE_HEAD_HALF_WIDTH },
    { x: baseX - normalX * PERT_ARROW_IMAGE_HEAD_HALF_WIDTH, y: baseY - normalY * PERT_ARROW_IMAGE_HEAD_HALF_WIDTH },
  ];
  const pointList = arrowHeadPoints.map(point => `${formatPertSvgNumber_(point.x)},${formatPertSvgNumber_(point.y)}`).join(' ');

  return `<polygon points="${pointList}" fill="${arrowColor || PERT_ARROW_COLOR}"/>`;
}

function createPertArrowRouteSvgBlob_(width, height, points, arrowColor) {
  return Utilities.newBlob(
    createPertArrowRouteSvg_(width, height, points, arrowColor),
    'image/svg+xml',
    PERT_ARROW_SVG_IMAGE_FILE_NAME
  );
}

function createPertArrowRouteSvg_(width, height, points, arrowColor) {
  const safeWidth = Math.max(1, Math.ceil(width));
  const safeHeight = Math.max(1, Math.ceil(height));
  const safeArrowColor = arrowColor || PERT_ARROW_COLOR;
  const pointList = points.map(point => `${formatPertSvgNumber_(point.x)},${formatPertSvgNumber_(point.y)}`).join(' ');
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${safeWidth}" height="${safeHeight}" viewBox="0 0 ${safeWidth} ${safeHeight}">`,
    `<polyline points="${pointList}" fill="none" stroke="${safeArrowColor}" stroke-width="${PERT_ARROW_IMAGE_STROKE_WIDTH}" stroke-linecap="round" stroke-linejoin="round"/>`,
    createPertSvgArrowHead_(points, safeArrowColor),
    '</svg>',
  ].join('');
}

function createPertArrowSvg_(width, height, startX, startY, endX, endY, arrowColor) {
  return createPertArrowRouteSvg_(width, height, [
    { x: startX, y: startY },
    { x: endX, y: endY },
  ], arrowColor);
}

function formatPertSvgNumber_(value) {
  return String(Math.round(value * 100) / 100);
}

function createPertArrowGrid_(rowsNeeded, columnsNeeded) {
  return Array.from({ length: rowsNeeded }, () => Array.from({ length: columnsNeeded }, () => ''));
}

function createPertOccupiedNodeCellSet_(positions) {
  const occupiedCells = new Set();

  positions.forEach(position => {
    const nodeRow = getPertNodeRow_(position);
    const nodeCol = getPertNodeColumn_(position);

    for (let rowOffset = 0; rowOffset < PERT_NODE_HEIGHT; rowOffset++) {
      for (let colOffset = 0; colOffset < PERT_NODE_WIDTH; colOffset++) {
        occupiedCells.add(getPertCellKey_(nodeRow + rowOffset, nodeCol + colOffset));
      }
    }
  });

  return occupiedCells;
}

function getPertCellKey_(row, col) {
  return `${row}:${col}`;
}

function drawPertSmartArrow_(arrowGrid, sourcePosition, targetPosition, successorIndex, incomingIndex, incomingCount, occupiedNodeCells) {
  const sourceRow = getPertNodeRow_(sourcePosition);
  const sourceCol = getPertNodeColumn_(sourcePosition);
  const targetRow = getPertNodeRow_(targetPosition);
  const targetCol = getPertNodeColumn_(targetPosition);
  const startPoint = getPertArrowStartPoint_(sourceRow, sourceCol);
  const endPoint = getPertArrowEndPoint_(targetRow, targetCol, incomingIndex, incomingCount);

  const verticalDelta = endPoint.row - startPoint.row;

  if (verticalDelta === 0 && !doesPertHorizontalRouteHitNode_(startPoint.row, startPoint.col, endPoint.col, occupiedNodeCells)) {
    drawPertHorizontalArrowLine_(arrowGrid, startPoint.row, startPoint.col, endPoint.col);
    return;
  }

  // A diagonal made from one glyph per spreadsheet cell looks like detached
  // slashes at normal zoom. Use joined horizontal/vertical border segments so
  // the fallback remains a single, continuous arrow on every Sheets client.
  drawPertOrthogonalSmartArrow_(arrowGrid, startPoint, endPoint, successorIndex, incomingIndex, occupiedNodeCells);
}


function drawPertWrappedArrow_(arrowGrid, startPoint, endPoint) {
  const lastCol = arrowGrid[0].length;
  drawPertHorizontalConnector_(arrowGrid, startPoint.row, startPoint.col, lastCol);
  drawPertVerticalConnector_(arrowGrid, lastCol, startPoint.row, endPoint.row);
  drawPertHorizontalArrowLine_(arrowGrid, endPoint.row, 1, endPoint.col);
}

function renderPertSmartArrow_(pert, sourcePosition, targetPosition, successorIndex, incomingIndex, incomingCount) {
  const sourceRow = getPertNodeRow_(sourcePosition);
  const sourceCol = getPertNodeColumn_(sourcePosition);
  const targetRow = getPertNodeRow_(targetPosition);
  const targetCol = getPertNodeColumn_(targetPosition);
  const startPoint = getPertArrowStartPoint_(sourceRow, sourceCol);
  const endPoint = getPertArrowEndPoint_(targetRow, targetCol, incomingIndex, incomingCount);

  if (endPoint.col < startPoint.col) return;

  const verticalDelta = endPoint.row - startPoint.row;

  if (verticalDelta === 0) {
    renderPertHorizontalArrowLine_(pert, startPoint.row, startPoint.col, endPoint.col);
    renderPertArrowHead_(pert, endPoint.row, endPoint.col, '➜');
    return;
  }

  renderPertOrthogonalSmartArrow_(pert, startPoint, endPoint, successorIndex, incomingIndex);
}

function getPertArrowStartPoint_(sourceRow, sourceCol) {
  return {
    row: sourceRow + Math.floor(PERT_NODE_HEIGHT / 2),
    col: sourceCol + PERT_NODE_WIDTH,
  };
}

function getPertArrowEndPoint_(targetRow, targetCol, incomingIndex, incomingCount) {
  return {
    row: getPertIncomingArrowRow_(targetRow, incomingIndex, incomingCount),
    col: targetCol - 1,
  };
}

function getPertIncomingArrowRow_(targetRow, incomingIndex, incomingCount) {
  return getPertDistributedNodeEdgeRow_(targetRow, incomingIndex, incomingCount);
}

function getPertDistributedNodeEdgeRow_(nodeRow, routeIndex, routeCount) {
  if (routeCount <= 1) return nodeRow + Math.floor(PERT_NODE_HEIGHT / 2);

  const availableOffsets = Array.from({ length: PERT_NODE_HEIGHT }, (_, index) => index);
  if (routeCount <= PERT_NODE_HEIGHT) {
    const step = (PERT_NODE_HEIGHT - 1) / (routeCount - 1);
    return nodeRow + Math.round(routeIndex * step);
  }

  return nodeRow + availableOffsets[routeIndex % availableOffsets.length];
}

function renderPertOrthogonalSmartArrow_(pert, startPoint, endPoint, successorIndex, incomingIndex) {
  const bendCol = getPertOrthogonalBendColumn_(startPoint, endPoint, successorIndex, incomingIndex);

  renderPertHorizontalConnector_(pert, startPoint.row, startPoint.col, bendCol);
  renderPertVerticalConnector_(pert, bendCol, startPoint.row, endPoint.row);
  renderPertHorizontalArrowLine_(pert, endPoint.row, bendCol, endPoint.col);
  renderPertArrowHead_(pert, endPoint.row, endPoint.col, '➜');
}

function drawPertOrthogonalSmartArrow_(arrowGrid, startPoint, endPoint, successorIndex, incomingIndex, occupiedNodeCells) {
  const bendCol = occupiedNodeCells
    ? getPertNodeAvoidingBendColumn_(startPoint, endPoint)
    : getPertOrthogonalBendColumn_(startPoint, endPoint, successorIndex, incomingIndex);
  const routeRow = getPertOrthogonalRouteRow_(arrowGrid, startPoint, endPoint, bendCol, occupiedNodeCells);

  if (routeRow === null) {
    drawPertHorizontalConnector_(arrowGrid, startPoint.row, startPoint.col, bendCol);
    drawPertVerticalConnector_(arrowGrid, bendCol, startPoint.row, endPoint.row);
    drawPertHorizontalArrowLine_(arrowGrid, endPoint.row, bendCol, endPoint.col);
    return;
  }

  const finalBendCol = Math.max(bendCol, endPoint.col - PERT_ARROW_END_PADDING);

  drawPertHorizontalConnector_(arrowGrid, startPoint.row, startPoint.col, bendCol);
  drawPertVerticalConnector_(arrowGrid, bendCol, startPoint.row, routeRow);
  drawPertHorizontalConnector_(arrowGrid, routeRow, bendCol, finalBendCol);
  drawPertVerticalConnector_(arrowGrid, finalBendCol, routeRow, endPoint.row);
  drawPertHorizontalArrowLine_(arrowGrid, endPoint.row, finalBendCol, endPoint.col);
}

function getPertOrthogonalBendColumn_(startPoint, endPoint, successorIndex, incomingIndex) {
  const startSpacerCol = startPoint.col + PERT_ARROW_START_PADDING;
  const endSpacerCol = endPoint.col - PERT_ARROW_END_PADDING;
  const centerCol = Math.floor((startSpacerCol + endSpacerCol) / 2);
  const routeOffset = successorIndex - incomingIndex;
  const bendCol = centerCol + Math.max(-2, Math.min(2, routeOffset));

  return Math.max(startSpacerCol, Math.min(endSpacerCol, bendCol));
}

function getPertNodeAvoidingBendColumn_(startPoint, endPoint) {
  const startSpacerCol = startPoint.col + PERT_ARROW_START_PADDING;
  const endSpacerCol = endPoint.col - PERT_ARROW_END_PADDING;
  return Math.max(startSpacerCol, Math.min(endSpacerCol, startSpacerCol));
}

function getPertOrthogonalRouteRow_(arrowGrid, startPoint, endPoint, bendCol, occupiedNodeCells) {
  if (!occupiedNodeCells) return null;

  const candidateRows = getPertGridRouteRowCandidates_(arrowGrid.length, startPoint.row, endPoint.row);

  const clearRows = candidateRows.filter(routeRow => {
    return isPertRouteClear_(routeRow, bendCol, endPoint.col, occupiedNodeCells);
  });

  if (clearRows.length === 0) return null;

  return clearRows.reduce((shortestRow, routeRow) => {
    const routeLength = getPertGridRouteLength_(startPoint, endPoint, bendCol, routeRow);
    const shortestRouteLength = getPertGridRouteLength_(startPoint, endPoint, bendCol, shortestRow);
    return routeLength < shortestRouteLength ? routeRow : shortestRow;
  }, clearRows[0]);
}

function getPertGridRouteLength_(startPoint, endPoint, bendCol, routeRow) {
  return Math.abs(bendCol - startPoint.col) +
    Math.abs(routeRow - startPoint.row) +
    Math.abs(endPoint.col - bendCol) +
    Math.abs(endPoint.row - routeRow);
}

function getPertGridRouteRowCandidates_(maxRow, startRow, endRow) {
  const topRow = Math.min(startRow, endRow);
  const bottomRow = Math.max(startRow, endRow);
  const middleRow = Math.round((startRow + endRow) / 2);
  const candidateRows = [middleRow, Math.max(1, topRow - 1), Math.min(maxRow, bottomRow + 1), startRow, endRow];

  for (let offset = 2; offset <= PERT_MAX_ORTHOGONAL_ROUTE_ROW_ATTEMPTS + 1; offset++) {
    candidateRows.push(Math.max(1, topRow - offset), Math.min(maxRow, bottomRow + offset));
  }

  return candidateRows.filter((row, index) => row >= 1 && row <= maxRow && candidateRows.indexOf(row) === index);
}

function isPertRouteClear_(row, startCol, endCol, occupiedNodeCells) {
  const minCol = Math.min(startCol, endCol);
  const maxCol = Math.max(startCol, endCol);

  for (let col = minCol; col <= maxCol; col++) {
    if (occupiedNodeCells.has(getPertCellKey_(row, col))) return false;
  }

  return true;
}

function doesPertHorizontalRouteHitNode_(row, startCol, endCol, occupiedNodeCells) {
  if (!occupiedNodeCells) return false;

  const minCol = Math.min(startCol, endCol);
  const maxCol = Math.max(startCol, endCol);

  for (let col = minCol; col <= maxCol; col++) {
    if (occupiedNodeCells.has(getPertCellKey_(row, col))) return true;
  }

  return false;
}


function canDrawPertContinuousRoute_(arrowGrid, startPoint, endPoint, occupiedNodeCells) {
  if (endPoint.col <= startPoint.col) return false;
  if (!occupiedNodeCells) return true;

  const visitedCells = getPertStraightOrDiagonalRouteCells_(startPoint, endPoint);
  return visitedCells.every(cell => !occupiedNodeCells.has(getPertCellKey_(cell.row, cell.col)));
}

function getPertStraightOrDiagonalRouteCells_(startPoint, endPoint) {
  const rowDelta = endPoint.row - startPoint.row;
  const colDelta = endPoint.col - startPoint.col;
  const steps = Math.max(Math.abs(rowDelta), Math.abs(colDelta), 1);
  const cells = [];
  const seen = new Set();

  for (let stepIndex = 0; stepIndex <= steps; stepIndex++) {
    const row = Math.round(startPoint.row + rowDelta * stepIndex / steps);
    const col = Math.round(startPoint.col + colDelta * stepIndex / steps);
    const key = getPertCellKey_(row, col);
    if (seen.has(key)) continue;

    seen.add(key);
    cells.push({ row, col });
  }

  return cells;
}

function canDrawPertDiagonalRoute_(arrowGrid, startPoint, endPoint, occupiedNodeCells) {
  if (endPoint.col <= startPoint.col || endPoint.row === startPoint.row) return false;

  const rowDelta = Math.abs(endPoint.row - startPoint.row);
  const colDelta = endPoint.col - startPoint.col;
  if (rowDelta > colDelta) return false;

  if (!occupiedNodeCells) return true;

  const step = endPoint.row > startPoint.row ? 1 : -1;
  for (let stepIndex = 0; stepIndex <= rowDelta; stepIndex++) {
    const row = startPoint.row + stepIndex * step;
    const col = startPoint.col + stepIndex;
    if (occupiedNodeCells.has(getPertCellKey_(row, col))) return false;
  }

  for (let col = startPoint.col + rowDelta; col <= endPoint.col; col++) {
    if (occupiedNodeCells.has(getPertCellKey_(endPoint.row, col))) return false;
  }

  return true;
}

function renderPertDiagonalArrow_(pert, startPoint, endPoint) {
  const step = endPoint.row > startPoint.row ? 1 : -1;
  const glyph = step > 0 ? '╲' : '╱';
  const arrowGlyph = step > 0 ? '↘' : '↗';
  const diagonalSteps = Math.abs(endPoint.row - startPoint.row);
  if (diagonalSteps === 0) {
    renderPertHorizontalArrowLine_(pert, startPoint.row, startPoint.col, endPoint.col);
    renderPertArrowHead_(pert, endPoint.row, endPoint.col, '➜');
    return;
  }

  for (let stepIndex = 0; stepIndex < diagonalSteps; stepIndex++) {
    const row = startPoint.row + stepIndex * step;
    const col = startPoint.col + stepIndex;
    renderPertDiagonalConnector_(pert, row, col, glyph);
  }

  const arrowCol = Math.min(endPoint.col, startPoint.col + diagonalSteps);

  if (arrowCol < endPoint.col) {
    renderPertDiagonalConnector_(pert, endPoint.row, arrowCol, glyph);
    renderPertHorizontalArrowLine_(pert, endPoint.row, arrowCol, endPoint.col);
    renderPertArrowHead_(pert, endPoint.row, endPoint.col, '➜');
  } else {
    renderPertArrowHead_(pert, endPoint.row, arrowCol, arrowGlyph);
  }
}

function drawPertDiagonalArrow_(arrowGrid, startPoint, endPoint) {
  const step = endPoint.row > startPoint.row ? 1 : -1;
  const glyph = step > 0 ? '╲' : '╱';
  const arrowGlyph = step > 0 ? '↘' : '↗';
  const diagonalSteps = Math.abs(endPoint.row - startPoint.row);

  if (diagonalSteps === 0) {
    drawPertHorizontalArrowLine_(arrowGrid, startPoint.row, startPoint.col, endPoint.col);
    return;
  }

  for (let stepIndex = 0; stepIndex < diagonalSteps; stepIndex++) {
    const row = startPoint.row + stepIndex * step;
    const col = startPoint.col + stepIndex;
    setPertArrowGlyph_(arrowGrid, row, col, glyph);
  }

  const arrowCol = Math.min(endPoint.col, startPoint.col + diagonalSteps);

  if (arrowCol < endPoint.col) {
    setPertArrowGlyph_(arrowGrid, endPoint.row, arrowCol, glyph);
    drawPertHorizontalArrowLine_(arrowGrid, endPoint.row, arrowCol, endPoint.col);
  } else {
    setPertArrowGlyph_(arrowGrid, endPoint.row, arrowCol, arrowGlyph);
  }
}

function renderPertStraightOrDiagonalArrow_(pert, startPoint, endPoint) {
  const rowDelta = endPoint.row - startPoint.row;
  const colDelta = endPoint.col - startPoint.col;
  const steps = Math.max(Math.abs(rowDelta), Math.abs(colDelta), 1);

  if (rowDelta === 0) {
    renderPertHorizontalArrowLine_(pert, startPoint.row, startPoint.col, endPoint.col);
    renderPertArrowHead_(pert, endPoint.row, endPoint.col, '➜');
    return;
  }

  let horizontalRunStart = null;
  let horizontalRunEnd = null;

  for (let stepIndex = 0; stepIndex < steps; stepIndex++) {
    const row = Math.round(startPoint.row + rowDelta * stepIndex / steps);
    const col = Math.round(startPoint.col + colDelta * stepIndex / steps);
    const nextRow = Math.round(startPoint.row + rowDelta * (stepIndex + 1) / steps);

    if (nextRow === row) {
      horizontalRunStart = horizontalRunStart === null ? col : horizontalRunStart;
      horizontalRunEnd = col;
      continue;
    }

    if (horizontalRunStart !== null) {
      renderPertHorizontalConnector_(pert, row, horizontalRunStart, horizontalRunEnd);
      horizontalRunStart = null;
      horizontalRunEnd = null;
    }

    renderPertDiagonalConnector_(pert, row, col, nextRow > row ? '╲' : '╱');
  }

  if (horizontalRunStart !== null) {
    renderPertHorizontalConnector_(pert, endPoint.row, horizontalRunStart, horizontalRunEnd);
  }

  renderPertArrowHead_(pert, endPoint.row, endPoint.col, rowDelta > 0 ? '↘' : '↗');
}

function drawPertStraightOrDiagonalArrow_(arrowGrid, startPoint, endPoint) {
  const rowDelta = endPoint.row - startPoint.row;
  const colDelta = endPoint.col - startPoint.col;
  const steps = Math.max(Math.abs(rowDelta), Math.abs(colDelta), 1);

  for (let stepIndex = 0; stepIndex < steps; stepIndex++) {
    const row = Math.round(startPoint.row + rowDelta * stepIndex / steps);
    const col = Math.round(startPoint.col + colDelta * stepIndex / steps);
    const nextRow = Math.round(startPoint.row + rowDelta * (stepIndex + 1) / steps);
    const glyph = nextRow === row ? '━' : nextRow > row ? '╲' : '╱';
    setPertArrowGlyph_(arrowGrid, row, col, glyph);
  }

  const arrowGlyph = rowDelta === 0 ? '▶' : rowDelta > 0 ? '↘' : '↗';
  setPertArrowGlyph_(arrowGrid, endPoint.row, endPoint.col, arrowGlyph);
}

function getPertNodeRow_(position) {
  return PERT_FIRST_NODE_ROW + position.rowOffset;
}

function getPertNodeColumn_(position) {
  const renderedLevel = position.renderedLevel === undefined ? position.level : position.renderedLevel;
  return PERT_FIRST_NODE_COLUMN + renderedLevel * PERT_NODE_COLUMN_SPACING;
}

function renderPertHorizontalArrowLine_(pert, row, startCol, arrowHeadCol) {
  if (arrowHeadCol >= startCol) {
    renderPertHorizontalConnector_(pert, row, startCol, arrowHeadCol);
  }
}

function drawPertHorizontalArrowLine_(arrowGrid, row, startCol, arrowHeadCol) {
  if (arrowHeadCol >= startCol) {
    drawPertHorizontalConnector_(arrowGrid, row, startCol, arrowHeadCol);
  }

  setPertArrowGlyph_(arrowGrid, row, arrowHeadCol, '▶');
}

function renderPertHorizontalConnector_(pert, row, startCol, endCol) {
  if (endCol < startCol) return;

  const connectorRange = pert.getRange(row, startCol, 1, endCol - startCol + 1);
  breakApartOverlappingMergedRanges_(connectorRange);
  connectorRange
    .clearContent()
    .setBorder(true, null, null, null, false, false, PERT_ARROW_COLOR, SpreadsheetApp.BorderStyle.SOLID);
}

function drawPertHorizontalConnector_(arrowGrid, row, startCol, endCol) {
  for (let col = startCol; col <= endCol; col++) {
    setPertArrowGlyph_(arrowGrid, row, col, '━');
  }
}

function renderPertVerticalConnector_(pert, col, startRow, endRow) {
  const topRow = Math.min(startRow, endRow);
  const rowCount = Math.abs(endRow - startRow) + 1;
  const connectorRange = pert.getRange(topRow, col, rowCount, 1);
  breakApartOverlappingMergedRanges_(connectorRange);
  connectorRange
    .clearContent()
    .setBorder(null, true, null, null, false, false, PERT_ARROW_COLOR, SpreadsheetApp.BorderStyle.SOLID);
}

function drawPertVerticalConnector_(arrowGrid, col, startRow, endRow) {
  const topRow = Math.min(startRow, endRow);
  const bottomRow = Math.max(startRow, endRow);

  for (let row = topRow; row <= bottomRow; row++) {
    setPertArrowGlyph_(arrowGrid, row, col, '┃');
  }
}

function setPertArrowGlyph_(arrowGrid, row, col, glyph) {
  const rowIndex = row - 1;
  const colIndex = col - 1;

  if (rowIndex < 0 || rowIndex >= arrowGrid.length) return;
  if (colIndex < 0 || colIndex >= arrowGrid[rowIndex].length) return;

  const existingGlyph = arrowGrid[rowIndex][colIndex];
  arrowGrid[rowIndex][colIndex] = mergePertArrowGlyphs_(existingGlyph, glyph);
}

function mergePertArrowGlyphs_(existingGlyph, newGlyph) {
  if (!existingGlyph || existingGlyph === newGlyph) return newGlyph;
  if (existingGlyph === '▶' || existingGlyph === '➜' || existingGlyph === '↗' || existingGlyph === '↘') return existingGlyph;
  if (newGlyph === '▶' || newGlyph === '➜' || newGlyph === '↗' || newGlyph === '↘') return newGlyph;
  if ((existingGlyph === '━' && newGlyph === '┃') || (existingGlyph === '┃' && newGlyph === '━') || (existingGlyph === '─' && newGlyph === '│') || (existingGlyph === '│' && newGlyph === '─')) return '┼';
  if (existingGlyph === '┼') return existingGlyph;
  return newGlyph;
}

function renderPertDiagonalConnector_(pert, row, col, glyph) {
  const connectorRange = pert.getRange(row, col);
  breakApartOverlappingMergedRanges_(connectorRange);
  connectorRange
    .clearContent()
    .setValue(glyph)
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('center')
    .setFontColor(PERT_ARROW_COLOR)
    .setFontSize(PERT_ARROW_FONT_SIZE)
    .setFontWeight('normal');
}

function renderPertArrowHead_(pert, row, col, glyph) {
  const arrowHeadRange = pert.getRange(row, col);
  breakApartOverlappingMergedRanges_(arrowHeadRange);
  arrowHeadRange
    .setValue(glyph)
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('right')
    .setFontColor(PERT_ARROW_COLOR)
    .setFontSize(PERT_ARROW_FONT_SIZE)
    .setFontWeight('normal');
}

function renderPertLegend_(pert, rowsNeeded, columnsNeeded) {
  const legendRow = rowsNeeded - 1;
  pert.getRange(legendRow, 1).setValue('Legend').setFontWeight('bold');
  const legendDescriptionRange = pert.getRange(legendRow, 2, 1, Math.max(1, columnsNeeded - 1));
  breakApartOverlappingMergedRanges_(legendDescriptionRange);
  legendDescriptionRange
    .mergeAcross()
    .setValue('Top: ES | Duration | EF; Middle: Activity ID; Bottom: LS | Slack | LF; Blue nodes: START/FINISH milestones; Light orange/red border: critical path')
    .setWrap(true);
}

function resizePertCells_(pert, rowsNeeded, columnsNeeded) {
  pert.setColumnWidths(1, columnsNeeded, PERT_CELL_WIDTH_PX);
  pert.setRowHeights(1, rowsNeeded, PERT_CELL_HEIGHT_PX);
}


function renderScheduleTitle_(sched) {
  const titleRange = sched.getRange(SCHED_TITLE_ROW, 1, 1, GANTT_FIRST_COLUMN - 1);
  breakApartOverlappingMergedRanges_(titleRange);
  titleRange
    .mergeAcross()
    .setValue('PROJECT SCHEDULING')
    .setFontWeight('bold')
    .setFontSize(14)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setBackground('#1f4e79')
    .setFontColor('#ffffff');
}

function renderTimelineHeaders_(sched, timeline) {
  const timelineLabelRange = sched.getRange(SCHED_TIMELINE_LABEL_ROW, GANTT_FIRST_COLUMN, 1, timeline.length);
  breakApartOverlappingMergedRanges_(timelineLabelRange);
  timelineLabelRange.mergeAcross().setValue('NUMBER OF DAYS');

  renderTensHeaders_(sched, timeline);
  sched.getRange(SCHED_TIMELINE_DAYS_ROW, GANTT_FIRST_COLUMN, 1, timeline.length).setValues([timeline]);

  sched.getRange(SCHED_TIMELINE_LABEL_ROW, GANTT_FIRST_COLUMN, SCHED_TIMELINE_DAYS_ROW, timeline.length)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
}


function renderTensHeaders_(sched, timeline) {
  const tensHeaderRange = sched.getRange(SCHED_TIMELINE_TENS_ROW, GANTT_FIRST_COLUMN, 1, timeline.length);
  breakApartOverlappingMergedRanges_(tensHeaderRange);
  tensHeaderRange.clearContent();

  for (let startDay = 1; startDay <= timeline.length; startDay += 10) {
    const endDay = Math.min(startDay + 9, timeline.length);
    const headerLabel = endDay;
    const headerRange = sched.getRange(SCHED_TIMELINE_TENS_ROW, GANTT_FIRST_COLUMN + startDay - 1, 1, endDay - startDay + 1);

    if (endDay > startDay) {
      breakApartOverlappingMergedRanges_(headerRange);
      headerRange.mergeAcross();
    }

    if (headerLabel) {
      headerRange.setValue(headerLabel);
    }
  }
}

function styleSchedule_(sched, activityCount, timelineLength) {
  const styledRowCount = activityCount + SCHED_FIRST_DATA_ROW - SCHED_HEADER_ROW;
  const tableRange = sched.getRange(SCHED_HEADER_ROW, 1, styledRowCount, 8);
  const timelineRange = sched.getRange(SCHED_TIMELINE_LABEL_ROW, GANTT_FIRST_COLUMN, activityCount + SCHED_FIRST_DATA_ROW - 1, timelineLength);

  tableRange.setBorder(true, true, true, true, true, true, '#000000', SpreadsheetApp.BorderStyle.SOLID);
  timelineRange.setBorder(true, true, true, true, true, true, '#000000', SpreadsheetApp.BorderStyle.SOLID);
  sched.getRange(SCHED_FIRST_DATA_ROW, GANTT_FIRST_COLUMN, activityCount, timelineLength)
    .setBorder(true, true, true, true, true, true, '#000000', SpreadsheetApp.BorderStyle.SOLID);
  sched.getRange(SCHED_HEADER_ROW, 1, 1, 8).setBackground('#ffffff');
  sched.getRange(SCHED_FIRST_DATA_ROW, 1, activityCount, 8).setBackground('#ffffff');
}


/**
 * Automatically create/regenerate Scheduling tabs when the spreadsheet opens.
 *
 * This catches existing or newly added WBS tabs even before a user edits activity
 * rows, so a matching Scheduling tab appears as soon as the script detects a
 * sheet with "WBS" in its name.
 */
function onOpen(e) {
  const ss = e && e.source ? e.source : SpreadsheetApp.getActiveSpreadsheet();
  addPertDiagramMenu_();
  generateScheduleForSpreadsheet_(ss, { skipIfBusy: true });
}

function addPertDiagramMenu_() {
  SpreadsheetApp.getUi()
    .createMenu('PERT Tools')
    .addItem('Generate Scheduling and PERT Sheets in Parallel', 'generateSchedule')
    .addItem('Generate Scheduling and PERT Sheets Sequentially', 'generateScheduleSequential')
    .addItem('Install Auto Schedule Trigger', 'installAutoScheduleTrigger')
    .addToUi();
}

/**
 * Automatically regenerate the schedule after edits on the WBS sheet.
 *
 * Simple triggers run automatically for user edits, so this removes the need
 * to manually re-run generateSchedule after changing WBS activity data.
 */
function onEdit(e) {
  if (!e || !e.range) return;

  const editedRange = e.range;
  const editedSheet = editedRange.getSheet();
  if (!isWbsSheetName_(editedSheet.getName()) || !isWbsActivityDataEdit_(editedRange)) return;

  generateScheduleForWbsSheetWithLock_(e.source || SpreadsheetApp.getActiveSpreadsheet(), editedSheet, { skipIfBusy: true });
}

function isWbsActivityDataEdit_(range) {
  const firstEditedRow = range.getRow();
  const lastEditedRow = firstEditedRow + range.getNumRows() - 1;
  const firstEditedColumn = range.getColumn();
  const lastEditedColumn = firstEditedColumn + range.getNumColumns() - 1;

  return lastEditedRow >= 2 && firstEditedColumn <= 4 && lastEditedColumn >= 1;
}

/**
 * Optional one-time setup for an installable change trigger.
 * Run this once if you also want schedule tabs to be created/regenerated after
 * structural spreadsheet changes such as adding/removing WBS tabs, rows, or columns.
 */
function installAutoScheduleTrigger() {
  const ss = SpreadsheetApp.getActive();
  const existingTrigger = ScriptApp.getProjectTriggers().some(trigger => {
    return trigger.getHandlerFunction() === 'autoGenerateSchedule' &&
      trigger.getEventType() === ScriptApp.EventType.ON_CHANGE;
  });

  if (existingTrigger) return;

  ScriptApp.newTrigger('autoGenerateSchedule')
    .forSpreadsheet(ss)
    .onChange()
    .create();
}

function resizeGanttCells_(sched, activityCount, timelineLength) {
  if (activityCount <= 0 || timelineLength <= 0) return;

  const totalRows = activityCount + SCHED_FIRST_DATA_ROW - 1;
  sched.setColumnWidths(GANTT_FIRST_COLUMN, timelineLength, GANTT_CELL_SIZE_PX);
  sched.setRowHeights(SCHED_TITLE_ROW, totalRows, GANTT_CELL_SIZE_PX);
}

function trimExtraScheduleColumns_(sheet, requiredColumns) {
  const extraColumns = sheet.getMaxColumns() - requiredColumns;

  if (extraColumns > 0) {
    sheet.deleteColumns(requiredColumns + 1, extraColumns);
  }
}

function trimExtraRows_(sheet, requiredRows) {
  const extraRows = sheet.getMaxRows() - requiredRows;

  if (extraRows > 0) {
    sheet.deleteRows(requiredRows + 1, extraRows);
  }
}

function ensureSheetSize_(sheet, requiredRows, requiredColumns) {
  if (sheet.getMaxRows() < requiredRows) {
    sheet.insertRowsAfter(sheet.getMaxRows(), requiredRows - sheet.getMaxRows());
  }

  if (sheet.getMaxColumns() < requiredColumns) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), requiredColumns - sheet.getMaxColumns());
  }
}

function preparePertDiagramSheet_(pert, requiredRows, requiredColumns) {
  removeGeneratedPertArrowImages_(pert);
  ensureSheetSize_(pert, requiredRows, requiredColumns);
  clearSheetRange_(pert, requiredRows, requiredColumns);
  trimExtraRows_(pert, requiredRows);
  trimExtraScheduleColumns_(pert, requiredColumns);
}

function clearPertDiagram_(pert) {
  removeGeneratedPertArrowImages_(pert);
  clearSheetRange_(pert, Math.min(pert.getMaxRows(), 50), Math.min(pert.getMaxColumns(), 26));
  trimExtraRows_(pert, 50);
  trimExtraScheduleColumns_(pert, 26);
}

function removeGeneratedPertArrowImages_(pert) {
  pert.getImages().forEach(image => {
    if (image.getAltTextTitle && image.getAltTextTitle() === PERT_ARROW_IMAGE_ALT_TEXT) {
      image.remove();
    }
  });
}

function clearSchedule_(sched) {
  clearSheet_(sched);
  trimExtraRows_(sched, 50);
  trimExtraScheduleColumns_(sched, 26);
}


function breakApartMergedRanges_(sheet) {
  const rows = sheet.getMaxRows();
  const cols = sheet.getMaxColumns();
  sheet.getRange(1, 1, rows, cols).getMergedRanges().forEach(range => range.breakApart());
}

function breakApartOverlappingMergedRanges_(range) {
  range.getMergedRanges().forEach(mergedRange => mergedRange.breakApart());
}

function clearSheet_(sheet) {
  clearSheetRange_(sheet, sheet.getMaxRows(), sheet.getMaxColumns());
}

function clearSheetRange_(sheet, rows, cols) {
  const boundedRows = Math.max(1, Math.min(rows, sheet.getMaxRows()));
  const boundedCols = Math.max(1, Math.min(cols, sheet.getMaxColumns()));
  const range = sheet.getRange(1, 1, boundedRows, boundedCols);
  breakApartOverlappingMergedRanges_(range);
  range
    .clearContent()
    .setBackground(null)
    .setFontWeight('normal')
    .setBorder(false, false, false, false, false, false);
}

function normalizeId_(value) {
  return String(value || '').trim();
}

function canonicalizeActivityId_(value) {
  return normalizeId_(value).toUpperCase();
}

function isBlankWbsRow_(row) {
  return row.every(value => normalizeId_(value) === '');
}

function isWbsHeaderRow_(row) {
  const activityHeader = canonicalizeHeader_(row[0]);
  const descriptionHeader = canonicalizeHeader_(row[1]);
  const predecessorHeader = canonicalizeHeader_(row[2]);
  const durationHeader = canonicalizeHeader_(row[3]);

  return /^(ACTIVITY|ACTIVITYNO|ACTIVITYID)$/.test(activityHeader) &&
    /^(ACTIVITY|ACTIVITIES|ACTIVITYDESCRIPTION|DESCRIPTION)$/.test(descriptionHeader) &&
    /^PREDECESSORS?$/.test(predecessorHeader) &&
    /^DURATIONS?$/.test(durationHeader);
}

function canonicalizeHeader_(value) {
  return normalizeId_(value).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function parsePredecessors_(value) {
  const text = String(value || '').trim();
  if (!text || /^[-\u2013\u2014]$/.test(text)) return [];

  const predecessors = [];
  text.split(/[;,\n]+/).forEach(part => {
    const token = normalizeId_(part);
    const rangeMatch = token.match(/^([A-Za-z]+|\d+)\s*[-\u2013\u2014]\s*([A-Za-z]+|\d+)$/);

    if (rangeMatch) {
      expandPredecessorRange_(rangeMatch[1], rangeMatch[2]).forEach(id => predecessors.push(id));
    } else {
      predecessors.push(token);
    }
  });

  return Array.from(new Set(predecessors.filter(Boolean)));
}

function expandPredecessorRange_(startId, endId) {
  const startToken = normalizeId_(startId);
  const endToken = normalizeId_(endId);

  if (/^\d+$/.test(startToken) && /^\d+$/.test(endToken)) {
    return expandNumericRange_(startToken, endToken);
  }

  if (/^[A-Za-z]+$/.test(startToken) && /^[A-Za-z]+$/.test(endToken)) {
    return expandAlphabeticRange_(startToken, endToken);
  }

  return [joinPredecessorRange_(startToken, endToken)];
}

function expandNumericRange_(startId, endId) {
  const start = Number(startId);
  const end = Number(endId);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start > end) {
    return [joinPredecessorRange_(startId, endId)];
  }

  const expanded = [];

  for (let id = start; id <= end; id++) {
    expanded.push(String(id));
  }

  return expanded;
}

function expandAlphabeticRange_(startId, endId) {
  const start = alphabeticIdToNumber_(startId);
  const end = alphabeticIdToNumber_(endId);
  if (start > end) return [joinPredecessorRange_(startId, endId)];

  const expanded = [];

  for (let id = start; id <= end; id++) {
    expanded.push(numberToAlphabeticId_(id, startId));
  }

  return expanded;
}

function joinPredecessorRange_(startId, endId) {
  return `${startId}-${endId}`;
}

function alphabeticIdToNumber_(id) {
  return id.toUpperCase().split('').reduce((total, letter) => {
    return total * 26 + letter.charCodeAt(0) - 64;
  }, 0);
}

function numberToAlphabeticId_(number, formatSource) {
  let value = number;
  let id = '';

  while (value > 0) {
    value--;
    id = String.fromCharCode(65 + (value % 26)) + id;
    value = Math.floor(value / 26);
  }

  return formatSource === formatSource.toLowerCase() ? id.toLowerCase() : id;
}


// Each WBS has its own generated S-Curve sheet.
function getOrCreateSCurveSheet_(ss, wbs) {
  const key = 'sCurveSheetIdForWbs_' + wbs.getSheetId();
  const properties = PropertiesService.getDocumentProperties();
  const savedId = properties.getProperty(key);
  const saved = savedId ? ss.getSheetById(Number(savedId)) : null;
  if (saved && saved.getSheetId() !== wbs.getSheetId() && !isWbsSheetName_(saved.getName())) return saved;

  WBS_SHEET_NAME_REPLACEMENT_PATTERN.lastIndex = 0;
  const base = truncateSheetName_(wbs.getName().replace(WBS_SHEET_NAME_REPLACEMENT_PATTERN, 'S-Curve'));
  let name = base;
  let suffix = 2;
  while (ss.getSheetByName(name)) {
    const ending = ' ' + suffix++;
    name = base.slice(0, MAX_SHEET_NAME_LENGTH - ending.length) + ending;
  }
  const sheet = ss.insertSheet(name, wbs.getIndex() + 1);
  properties.setProperty(key, String(sheet.getSheetId()));
  return sheet;
}

function clearExistingSCurve_(ss, wbs) {
  const key = 'sCurveSheetIdForWbs_' + wbs.getSheetId();
  const id = PropertiesService.getDocumentProperties().getProperty(key);
  const sheet = id ? ss.getSheetById(Number(id)) : null;
  if (!sheet || sheet.getSheetId() === wbs.getSheetId() || isWbsSheetName_(sheet.getName())) return;
  removeSCurveLineImages_(sheet);
  sheet.getCharts().forEach(chart => sheet.removeChart(chart));
  clearSheet_(sheet);
}

function renderSCurve_(sheet, schedule) {
  removeSCurveLineImages_(sheet);
  sheet.getCharts().forEach(chart => sheet.removeChart(chart));
  clearSheet_(sheet);
  if (!schedule.length) return;

  const days = Math.ceil(Math.max(...schedule.map(activity => activity.earlyFinish)));
  const firstRow = 4;
  const firstDayColumn = 5;
  const cellWidth = 28;
  const cellHeight = 22;
  const plotRows = Math.max(10, schedule.length);
  const summaryRow = firstRow + plotRows + 3;
  ensureSheetSize_(sheet, summaryRow + days + 2, Math.max(firstDayColumn + days - 1, 8));

  sheet.getRange(1, 1, 1, 4).mergeAcross()
    .setValue('PLANNED COST S-CURVE').setFontWeight('bold')
    .setBackground('#1f4e79').setFontColor('#ffffff').setHorizontalAlignment('center');
  sheet.getRange(2, 1, 1, 4).mergeAcross()
    .setValue('Blue line: cumulative planned cost, 0% at bottom and 100% at top')
    .setFontSize(9).setWrap(true);
  sheet.getRange(3, 1, 1, 4).setValues([['Activity ID', 'Activity Description', 'Predecessor', 'Duration']])
    .setFontWeight('bold');
  sheet.getRange(1, firstDayColumn, 1, days).mergeAcross().setValue('NUMBER OF DAYS')
    .setHorizontalAlignment('center').setFontWeight('bold');
  sheet.getRange(3, firstDayColumn, 1, days)
    .setValues([Array.from({ length: days }, (_, i) => i + 1)])
    .setHorizontalAlignment('center').setFontWeight('bold');

  const rows = schedule.map(activity => [
    activity.id, activity.name, activity.predecessors.length ? activity.predecessors.join(',') : '-', activity.duration
  ]);
  sheet.getRange(firstRow, 1, rows.length, 4).setValues(rows);
  const bars = schedule.map(activity => Array.from({ length: days }, (_, i) =>
    i + 1 >= activity.earlyStart && i < activity.earlyFinish ? '#4CAF50' : null));
  sheet.getRange(firstRow, firstDayColumn, rows.length, days).setBackgrounds(bars);
  sheet.getRange(3, 1, rows.length + 1, 4).setBorder(true, true, true, true, true, true);
  sheet.getRange(1, firstDayColumn, plotRows + 3, days).setBorder(true, true, true, true, true, true);
  sheet.setColumnWidths(firstDayColumn, days, cellWidth);
  sheet.setRowHeights(firstRow, plotRows, cellHeight);
  sheet.setColumnWidth(1, 100);
  sheet.setColumnWidth(2, 240);
  sheet.setColumnWidth(3, 120);
  sheet.setColumnWidth(4, 90);
  sheet.setFrozenRows(3);

  const total = schedule.reduce((sum, activity) => sum + activity.cost, 0);
  let cumulative = 0;
  const progress = [[0, 0, 0, 0]];
  for (let day = 1; day <= days; day++) {
    const daily = schedule.reduce((sum, activity) => {
      const start = activity.earlyStart - 1;
      const overlap = Math.max(0, Math.min(day, start + activity.duration) - Math.max(day - 1, start));
      return sum + activity.cost * overlap / activity.duration;
    }, 0);
    cumulative += daily;
    progress.push([day, daily, cumulative, total ? cumulative / total : 0]);
  }
  sheet.getRange(summaryRow, 1, 1, 4)
    .setValues([['Day', 'Daily Planned Cost', 'Cumulative Cost', 'Cumulative %']]).setFontWeight('bold');
  sheet.getRange(summaryRow + 1, 1, progress.length, 4).setValues(progress);
  sheet.getRange(summaryRow + 1, 2, progress.length, 2).setNumberFormat('#,##0.00');
  sheet.getRange(summaryRow + 1, 4, progress.length, 1).setNumberFormat('0.00%');
  if (total > 0) {
    drawSCurveLineOnGantt_(sheet, progress, days, plotRows, firstRow, firstDayColumn, cellWidth, cellHeight);
  } else {
    sheet.getRange(2, 1).setValue('No S-Curve line: enter a positive Cost in WBS column E.');
  }
}

function removeSCurveLineImages_(sheet) {
  sheet.getImages().forEach(image => {
    if (image.getAltTextTitle && image.getAltTextTitle() === 'Generated S-Curve line') image.remove();
  });
}

function drawSCurveLineOnGantt_(sheet, progress, days, plotRows, firstRow, firstColumn, cellWidth, cellHeight) {
  const width = days * cellWidth;
  const height = plotRows * cellHeight;
  const points = progress.map(row => ({
    x: 2 + row[0] / days * Math.max(0, width - 5),
    y: 2 + (1 - Math.max(0, Math.min(1, row[3]))) * Math.max(0, height - 5)
  }));
  // Render at a bounded resolution and scale the image to the Gantt grid.
  const scale = Math.min(1, 1600 / width, 1000 / height);
  const rasterWidth = Math.max(1, Math.round(width * scale));
  const rasterHeight = Math.max(1, Math.round(height * scale));
  const rasterPoints = points.map(point => ({
    x: point.x * (rasterWidth - 1) / Math.max(1, width - 1),
    y: point.y * (rasterHeight - 1) / Math.max(1, height - 1)
  }));
  const indexedBlob = createSCurveIndexedLine_(rasterWidth, rasterHeight, rasterPoints);
  if (indexedBlob) {
    sheet.insertImage(indexedBlob, firstColumn, firstRow)
      .setAltTextTitle('Generated S-Curve line')
      .setWidth(width).setHeight(height);
    return;
  }
  // Use one transparent image when possible. Larger plots use overlapping
  // tiles so the stroke remains continuous at the image boundaries.
  const singleImage = width * height <= 400000 && width <= 2000 && height <= 2000;
  const columnStep = singleImage ? days : 16;
  const rowStep = singleImage ? plotRows : 16;
  const overlap = 3;
  for (let col = 0; col < days; col += columnStep) {
    for (let row = 0; row < plotRows; row += rowStep) {
      const left = Math.max(0, col * cellWidth - overlap);
      const top = Math.max(0, row * cellHeight - overlap);
      const right = Math.min(width, Math.min(days, col + columnStep) * cellWidth + overlap);
      const bottom = Math.min(height, Math.min(plotRows, row + rowStep) * cellHeight + overlap);
      const tileWidth = right - left;
      const tileHeight = bottom - top;
      const rgba = createTransparentRgbaBuffer_(tileWidth, tileHeight);
      let visible = false;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        if (b.x + 3 < left || a.x - 3 >= right ||
            Math.max(a.y, b.y) + 3 < top || Math.min(a.y, b.y) - 3 >= bottom) continue;
        drawPertPngLine_(rgba, tileWidth, tileHeight, a.x - left, a.y - top,
          b.x - left, b.y - top, 3, { red: 20, green: 55, blue: 180 });
        visible = true;
      }
      if (!visible) continue;
      const blob = Utilities.newBlob(createPngBytes_(tileWidth, tileHeight, rgba), 'image/png', 's-curve.png');
      const anchorColumn = firstColumn + col - (col > 0 ? 1 : 0);
      const anchorRow = firstRow + row - (row > 0 ? 1 : 0);
      const xOffset = col > 0 ? cellWidth - overlap : 0;
      const yOffset = row > 0 ? cellHeight - overlap : 0;
      sheet.insertImage(blob, anchorColumn, anchorRow, xOffset, yOffset)
        .setAltTextTitle('Generated S-Curve line')
        .setWidth(tileWidth).setHeight(tileHeight);
    }
  }
}

function orderGeneratedTabs_(ss, wbs, sched, sCurve, pert) {
  const active = ss.getActiveSheet();
  try {
    let previous = wbs;
    [sched, sCurve, pert].forEach(sheet => {
      if (sheet.getIndex() !== previous.getIndex() + 1) {
        const destination = previous.getIndex() + (sheet.getIndex() > previous.getIndex() ? 1 : 0);
        ss.setActiveSheet(sheet);
        ss.moveActiveSheet(destination);
      }
      previous = sheet;
    });
  } finally {
    ss.setActiveSheet(active);
  }
}


// A transparent indexed PNG uses one bit per pixel. This lets most plots
// fit in a single Sheets image without seams between separate images.
function createSCurveIndexedLine_(width, height, points) {
  const stride = Math.ceil(width / 8);
  if (width < 1 || height < 1 || width > 20000 || height > 20000 ||
      (stride + 1) * height > 1500000) return null;
  const pixels = new Uint8Array(stride * height);
  function paint(x, y) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const px = x + dx;
        const py = y + dy;
        if (px < 0 || px >= width || py < 0 || py >= height) continue;
        pixels[py * stride + (px >> 3)] |= 1 << (7 - (px & 7));
      }
    }
  }
  for (let i = 1; i < points.length; i++) {
    let x = Math.round(points[i - 1].x);
    let y = Math.round(points[i - 1].y);
    const endX = Math.round(points[i].x);
    const endY = Math.round(points[i].y);
    const dx = Math.abs(endX - x);
    const dy = -Math.abs(endY - y);
    const sx = x < endX ? 1 : -1;
    const sy = y < endY ? 1 : -1;
    let error = dx + dy;
    while (true) {
      paint(x, y);
      if (x === endX && y === endY) break;
      const twice = 2 * error;
      if (twice >= dy) { error += dy; x += sx; }
      if (twice <= dx) { error += dx; y += sy; }
    }
  }
  const scanlines = [];
  for (let y = 0; y < height; y++) {
    scanlines.push(0);
    for (let x = 0; x < stride; x++) scanlines.push(pixels[y * stride + x]);
  }
  const bytes = [137, 80, 78, 71, 13, 10, 26, 10].concat(
    createPngChunk_('IHDR', uint32Bytes_(width).concat(uint32Bytes_(height), [1, 3, 0, 0, 0])),
    createPngChunk_('PLTE', [0, 0, 0, 20, 55, 180]),
    createPngChunk_('tRNS', [0, 255]),
    createPngChunk_('IDAT', createZlibStoredBlock_(scanlines)),
    createPngChunk_('IEND', [])
  );
  return Utilities.newBlob(toAppsScriptSignedBytes_(bytes), 'image/png', 's-curve.png');
}
