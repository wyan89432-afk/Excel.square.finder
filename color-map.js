// Exact 000-999 color map from the user's color driving.xlsx,
// worksheet "All 000-999 Color Read": 48 unique patterns + 1000 six-bit indexes.
const COLOR_DRIVING_DATA_BASE64 = "MAAAAIADAEECACICABQCAAwCABACAIACAAAEACEBghIBhAwBiAwBkBIBoCEBwEABgCEBQhEARAsASAUAUAsAYBEAQBIBJAsAKAYAMAYAIAwBGAUAEAADAAECAAICAAQCAAgCACACAEACAAEBAgIBBAQBCAgBEBABICABQAEABAMACAkAIAIAEAoAQAQAQAACAEAgDERhDMIRBEiiLEzjPAIiQJE0UZUzJNBgXVhGNYQSWYS2YRNTLNKlFdolLQYzYZtmWJEyNFSGXdYAJYJTUZMUQQJyPE7DLEqCHEGAJMrCNM4TAFznfaARigjHISNZmieadEg3puq2Voo3jh6pslm7fGRKfuWWuQxYqmoJmmvbGObGbqZxVk54rlm2niH6iGjVum2FigIiQJE0UZWDcBwykqV5ogIHcJ33gUYIIRyHjGRpntHYId2Yqtsqkd44eqTKZlP5kSn5lVtGmWCpqiVortVpmBu7mcbpoOG5Ztl6hkMCDdaFZVSTdEg3puq2VhDCcchIluY5dBzAdd4HGtaIcBwykqV5pWOHdGOqbphKeuPokSqbbeVHpuRXbtRqgqWqlqDZVKdhbuxmGoQSWYS2YROjeOPokSqbtdHYId2YqttqjQjHISNZmoTXcQDXeR+okSPCcchIlpuajh3SjamKsSrpjaNHqlO2lR+Zkl/JtKsJlqpagsUiXVqhXdKyfGRKfuWWuRLpjaNHqmx2pWOHdGOqbho5IhyHjGRZfF7HAVznvVpJjgjHISN5bWo6dkg3plLGqqQ3jh65uNlWvmRKvgYzYZtmWJHCgKWqlqC5tlP5kSn5lVuGqaQ3jh6pspuajh3SjamqleSIcBwykgb4eR0HcJ1nmSU5IhyHjNG6qenYId2otBmrkt44ekNDZdhlDVDSGObGbqZxVpQJlqpaguaabeVHpuRXbhirkt44eqR6bWo6dkg3ppZZkiPCccg4GODndRzAddBpluSIcBySVOumpmOHdIJTUZMUQQLihOeaZesZotVpmBu7mcZJrSZYqmoJmlO2lR+Zkl8pZaxKeuPokdG6qenYId0InWZJjgjHIUJogJ/XcQCHoKdZkiPCccfjNMyiJMjxiGjVum2Fig4anmuWrWfYVKdhbuxmGky7mmCpqiW4uNlWvmRKvkqbsSrpjaOXVOumpmOHdAh6miU5Ihx3iKEBvl7HAQ==";
function decodeColorDrivingBase64(input) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let output = "";
  let buffer = 0;
  let bitCount = 0;
  for (const char of input) {
    if (char === "=") break;
    const value = alphabet.indexOf(char);
    if (value < 0) continue;
    buffer = (buffer << 6) | value;
    bitCount += 6;
    if (bitCount >= 8) {
      bitCount -= 8;
      output += String.fromCharCode((buffer >> bitCount) & 255);
      buffer &= (1 << bitCount) - 1;
    }
  }
  return output;
}
const COLOR_DRIVING_RAW = decodeColorDrivingBase64(COLOR_DRIVING_DATA_BASE64);
const COLOR_DRIVING_PATTERN_COUNT = COLOR_DRIVING_RAW.charCodeAt(0);
const COLOR_DRIVING_INDEX_OFFSET = 1 + COLOR_DRIVING_PATTERN_COUNT * 3;
const COLOR_DRIVING_ORDERS = {
  diamond: ["Yellow", "Green", "Red", "Blue", "Pink", "Royal Purple", "Brown", "Cyan/Turquoise"],
  star: ["Blue", "Red", "White"],
  vertical: ["Yellow", "Green", "Red", "Blue", "Pink", "Royal Purple", "Brown", "Cyan/Turquoise"]
};

// Front-zero is the default. The Color Map toggle switches this to back/trailing-zero.
let colorDrivingZeroMode = 'front';

function getZeroGap(firstDigit, secondDigit) {
  const first = Number(firstDigit);
  const second = Number(secondDigit);
  if (first === 0 && second !== 0) return second - 1;
  if (first !== 0 && second === 0) return 9 - first;
  if (first === second) return 0;
  return Math.abs(first - second) - 1;
}

function getZeroGapColorMask(gap) {
  return gap >= 1 && gap <= 8 ? (1 << (gap - 1)) : 0;
}

function getZeroColorDrivingPattern(digits) {
  const values = digits.split('').map(Number);
  const nonZero = values.filter(value => value !== 0);
  if (!nonZero.length) return { diamond: 0, star: 0, vertical: 0 };

  const firstNonZero = nonZero[0];
  const lastNonZero = nonZero[nonZero.length - 1];
  const isBackMode = colorDrivingZeroMode === 'back';
  const zeroPairGap = isBackMode
    ? getZeroGap(lastNonZero, 0)
    : getZeroGap(0, firstNonZero);
  const nonZeroPairGap = getZeroGap(firstNonZero, lastNonZero);
  const stickGap = isBackMode
    ? getZeroGap(firstNonZero, 0)
    : getZeroGap(0, lastNonZero);

  const sorted = [...values].sort((left, right) => left - right);
  const hasThreeConsecutive = sorted[0] + 1 === sorted[1] &&
    sorted[1] + 1 === sorted[2];
  const hasTwoConsecutive = values.some((value, index) =>
    values.some((other, otherIndex) => index !== otherIndex && Math.abs(value - other) === 1)
  );

  return {
    diamond: getZeroGapColorMask(zeroPairGap) | getZeroGapColorMask(nonZeroPairGap),
    star: hasThreeConsecutive ? (1 << 2) : hasTwoConsecutive ? (1 << 0) : 0,
    vertical: getZeroGapColorMask(stickGap)
  };
}

function getColorDrivingPattern(number) {
  const numericNumber = Number(number);
  if (Number.isInteger(numericNumber) && numericNumber >= 0 && numericNumber <= 999) {
    const digits = String(numericNumber).padStart(3, '0');
    if (digits.includes('0')) return getZeroColorDrivingPattern(digits);
  }

  const bitPosition = numericNumber * 6;
  const bytePosition = COLOR_DRIVING_INDEX_OFFSET + (bitPosition >> 3);
  const shift = bitPosition & 7;
  const lowByte = COLOR_DRIVING_RAW.charCodeAt(bytePosition);
  const highByte = bytePosition + 1 < COLOR_DRIVING_RAW.length
    ? COLOR_DRIVING_RAW.charCodeAt(bytePosition + 1) : 0;
  const index = ((lowByte | (highByte << 8)) >> shift) & 0x3F;
  const patternOffset = 1 + index * 3;
  return {
    diamond: COLOR_DRIVING_RAW.charCodeAt(patternOffset),
    star: COLOR_DRIVING_RAW.charCodeAt(patternOffset + 1),
    vertical: COLOR_DRIVING_RAW.charCodeAt(patternOffset + 2)
  };
}

function getColorDrivingMatches(selections) {
  if (!Array.isArray(selections) || selections.length === 0) return [];
  const requirements = selections.map(selection => {
    const order = COLOR_DRIVING_ORDERS[selection.shape];
    const colorIndex = order ? order.indexOf(selection.colorName) : -1;
    return colorIndex < 0 ? null : { shape: selection.shape, bit: 1 << colorIndex };
  });
  if (requirements.some(item => item === null)) return [];

  const matches = [];
  for (let number = 0; number <= 999; number++) {
    const pattern = getColorDrivingPattern(number);
    if (requirements.every(req => (pattern[req.shape] & req.bit) !== 0)) {
      matches.push(String(number).padStart(3, "0"));
    }
  }
  return matches;
}
