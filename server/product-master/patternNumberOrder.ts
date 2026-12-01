/** Compare digits as strings to preserve leading-zero aliases and avoid numeric overflow. */
export const patternNumberDigits="TRIM(LEADING '0' FROM REGEXP_REPLACE(m.master_no,'^[A-Za-z]+',''))";
