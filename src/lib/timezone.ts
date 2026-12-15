const zone = 'America/Sao_Paulo';
function parts(date: Date) {
  const fields = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year:'numeric', month:'2-digit',
    day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23' }).formatToParts(date);
  const values=Object.fromEntries(fields.map(field=>[field.type,Number(field.value)]));
  return [values.year,values.month-1,values.day,values.hour,values.minute,values.second] as const;
}

/**
 * Converts a date selected by user (in Brasília time) to UTC for database storage.
 * User selects 14:00 Brasília → stored as 17:00 UTC
 */
export function brasiliaToUTC(date: Date): Date {
  const wall=Date.UTC(date.getFullYear(),date.getMonth(),date.getDate(),date.getHours(),date.getMinutes(),date.getSeconds(),date.getMilliseconds());
  let instant=wall;
  for(let attempt=0;attempt<2;attempt++) {
    const displayed=Date.UTC(...parts(new Date(instant)),date.getMilliseconds());
    instant+=wall-displayed;
  }
  return new Date(instant);
}

/**
 * Converts a UTC date from database to Brasília time for display.
 * Stored as 17:00 UTC → displayed as 14:00 Brasília
 */
export function utcToBrasilia(date: Date | string): Date {
  const instant=new Date(date);
  return new Date(...parts(instant),instant.getMilliseconds());
}

/**
 * Formats a date for display with Brasília timezone indicator
 */
export function formatBrasiliaDate(date: Date | string, formatStr?: string): string {
  return new Date(date).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }) + ' (Brasília)';
}

/**
 * Gets current time in Brasília for comparison/validation
 */
export function getNowInBrasilia(): Date {
  return utcToBrasilia(new Date());
}
