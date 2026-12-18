// Derived from the user's color driving.xlsx: complete mapping for 000-999.
// Each number points to a 5-hex-digit pattern: 2 diamond bits, 1 star bit, 2 vertical bits.
const COLOR_DRIVING_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const COLOR_DRIVING_PATTERNS = "00000803004120022200142000C20010200802000040021182121840C1880C190121A0211C04018021142110440B048050500B06011040121240B02806030060200C1180501000300012000220004200082002020040200011020210404108081101012020140010040300809020020100A0400404000200";
const COLOR_DRIVING_INDEX = "ABCDEFGDCHBBIJKLMNOPCICQRSTUVODJQDWXYZUNEKRWEabYTMFLSXaFaXSLGMTYbaGWRKDNUZYXWDQJCOVUTSRQCIHPONMLKJIHBBIJKLMNOPBAcdefgGhiIccIjklmnoJdIdjpqbrVKejjekqsZtLfkpkflbZuMglqqlgmrtNGmbsbmGnVOhnrZZrnhoPioVtutVoiCICQRSTUVOIccIjklmnoCcAcdefgGhQIccIjklmnRjdIdjpqbrSkejjekqsZTlfkpkflbZUmglqqlgmrVnGmbsbmGnOohnrZZrnhDJQDWXYZUNJdIdjpqbrVQIccIjklmnDdcAcdefgGWjIccIjklmXpjdIdjpqbYqkejjekqsZblfkpkflbUrmglqqlgmNVnGmbsbmGEKRWEabYTMKejjekqsZtRjdIdjpqbrWjIccIjklmEedcAcdefgakjIccIjklbqpjdIdjpqYsqkejjekqTZblfkpkflMtrmglqqlgFLSXaFaXSLLfkpkflbZuSkejjekqsZXpjdIdjpqbakjIccIjklFfedcAcdevalkjIccIjkXbqpjdIdjpSZsqkejjekLuZblvkpkvGMTYbaGWRKMglqqlgmrtTlfkpkflbZYqkejjekqsbqpjdIdjpqalkjIccIjkGgfedcAcdeWmlkjIccIjRrbqpjdIdjKtZsqkejjeDNUZYXWDQJNGmbsbmGnVUmglqqlgmrZblfkpkflbYsqkejjekqXbqpjdIdjpWmlkjIccIjDGgfedcAcdQnmlkjIccIJVrbqpjdIdCOVUTSRQCIOhnrZZrnhoVnGmbsbmGnUrmglqqlgmTZblfkpkflSZsqkejjekRrbqpjdIdjQnmlkjIccIChGgfedcAcIonmlkjIccHPONMLKJIHPioVtutVoiOohnrZZrnhNVnGmbsbmGMtrmglqqlgLuZblvkpkvKtZsqkejjeJVrbqpjdIdIonmlkjIccHihGgvedcA";
const COLOR_DRIVING_ORDERS = {
  diamond: ["Yellow", "Green", "Red", "Blue", "Pink", "Royal Purple", "Brown", "Cyan/Turquoise"],
  star: ["Blue", "Red", "White"],
  vertical: ["Yellow", "Green", "Red", "Blue", "Pink", "Royal Purple", "Brown", "Cyan/Turquoise"]
};

function getColorDrivingNumbers(shape, colorName) {
  const order = COLOR_DRIVING_ORDERS[shape];
  if (!order) return [];
  const colorIndex = order.indexOf(colorName);
  if (colorIndex < 0) return [];
  const bit = 1 << colorIndex;
  const offset = shape === "diamond" ? 0 : (shape === "star" ? 2 : 3);
  const width = shape === "star" ? 1 : 2;
  const matches = [];

  for (let number = 0; number <= 999; number++) {
    const patternId = COLOR_DRIVING_ALPHABET.indexOf(COLOR_DRIVING_INDEX[number]);
    if (patternId < 0) continue;
    const record = COLOR_DRIVING_PATTERNS.slice(patternId * 5, patternId * 5 + 5);
    const mask = parseInt(record.slice(offset, offset + width), 16);
    if ((mask & bit) !== 0) matches.push(String(number).padStart(3, "0"));
  }
  return matches;
}
