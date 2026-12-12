/** Convert a Date object or ISO string returned by pg/SQLite into a canonical ISO string. */
export function toIsoTimestamp(value) {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : String(value);
}

export function timestampColumnExpr(dialect, column) {
  return dialect === 'postgres' ? column : `datetime(${column})`;
}

export function timestampParamExpr(dialect, paramRef) {
  return dialect === 'postgres' ? `${paramRef}::timestamptz` : `datetime(${paramRef})`;
}

export function compareTimestampExpr(dialect, column, operator, paramRef) {
  return `${timestampColumnExpr(dialect, column)} ${operator} ${timestampParamExpr(dialect, paramRef)}`;
}

export function scalarMaxFn(dialect) {
  return dialect === 'postgres' ? 'GREATEST' : 'MAX';
}
