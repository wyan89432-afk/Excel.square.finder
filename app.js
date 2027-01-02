// Global state
let tableData = JSON.parse(JSON.stringify(TABLE_DATA));
let headers = [...TABLE_HEADERS];
let searchResults = null;
let activeColorSearch = null;
let selectedColorFilters = [];
let colorMapNumberSearch = { entries: [] };
let colorMapGapGroups = [];
let activeColorMapGapGroup = null;
let colorMapGapDirection = null;
const COLOR_MAP_NUMBER_HIGHLIGHT_COLORS = ['#FFFF00', '#00FF00', '#FF0000'];
let sourceRowLabels = [];
let zoomLevels = { table1: 1, additionTable: 1, table2: 1, table3: 1, table4: 1, table5: 1, table6: 1, bkBreak: 1 };

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    // Render immediately, then replace the row labels with the live "0" column
    // from key_and_one_change when it is available.
    sourceRowLabels = tableData.map((_, i) => String(i + 1));
    renderTable1();
    renderBkBreakTable();
    renderColorMapTable();
    setupZoom();
    setupAdditionSearch();
    setupColorMapNumberSearch();
    setupColorMapGapSearch();
    setupColorMapZeroModeToggle();
    const searchInput = document.getElementById('searchInput');
    document.querySelectorAll('.color-palette [data-map-type]').forEach((button) => {
        button.addEventListener('click', () => togglePaletteColor(button));
    });
    document.getElementById('clearColorSelection').addEventListener('click', clearPaletteSelection);
    document.getElementById('colorSummaryToggle').addEventListener('click', toggleColorSummary);
    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') performSearch();
    });
    // Wire controls before awaiting the optional external row-label source.
    await loadSourceRowLabels();
});

// ============ LIVE ROW LABEL SOURCE ============
// The row-number column is intentionally tied to the "0" column of
// key_and_one_change. This keeps row labels aligned with the source table
// even when the main table is horizontally scrolled.
const ROW_LABEL_SOURCE = 'https://wyan89432-afk.github.io/key_and_one_change/fixed-table.csv';

function parseCsvLine(line) {
    const values = [];
    let value = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (quoted && line[i + 1] === '"') {
                value += '"';
                i++;
            } else {
                quoted = !quoted;
            }
        } else if (ch === ',' && !quoted) {
            values.push(value.trim());
            value = '';
        } else {
            value += ch;
        }
    }
    values.push(value.trim());
    return values;
}

function getRowLabel(rowIndex) {
    return sourceRowLabels[rowIndex] ?? String(rowIndex + 1);
}

async function loadSourceRowLabels() {
    try {
        const response = await fetch(ROW_LABEL_SOURCE + '?v=' + Date.now(), {
            cache: 'no-store'
        });
        if (!response.ok) throw new Error('Source table request failed: ' + response.status);

        const csv = (await response.text()).replace(/^\\uFEFF/, '');
        const lines = csv.split(/\\r?\\n/).filter(line => line.trim() !== '');
        if (!lines.length) throw new Error('Source table is empty');

        const header = parseCsvLine(lines[0]).map(v => v.trim());
        const zeroColumnIndex = header.findIndex(v => v === '0');
        if (zeroColumnIndex < 0) throw new Error('Source table has no "0" column');

        const labels = lines.slice(1).map(line => parseCsvLine(line)[zeroColumnIndex] ?? '');
        if (!labels.length) throw new Error('Source table has no data rows');

        sourceRowLabels = tableData.map((_, i) => {
            const label = labels[i];
            return label === undefined || label === '' ? String(i + 1) : label;
        });

        renderTable1();
        renderColorMapTable();
        if (searchResults) renderTable2();
        if (searchResults) {
            renderTable3();
            renderTable4();
        }
    } catch (error) {
        // Keep the app usable if the external source is temporarily unavailable.
        // The fallback is the original 1,2,3... row numbering.
        console.warn('Could not load live row labels from key_and_one_change:', error);
    }
}

// ============ ZOOM FEATURE ============
function setupZoom() {
    ['table1Wrapper', 'additionTableWrapper', 'table2Wrapper', 'table3Wrapper', 'table4Wrapper', 'table5Wrapper', 'table6Wrapper', 'bkBreakWrapper'].forEach(id => {
        const wrapper = document.getElementById(id);
        if (!wrapper) return;
        wrapper.addEventListener('wheel', (e) => {
            if (e.ctrlKey) {
                e.preventDefault();
                const tableKey = id.replace('Wrapper', '');
                const delta = e.deltaY > 0 ? -0.05 : 0.05;
                zoomLevels[tableKey] = Math.max(0.3, Math.min(3, zoomLevels[tableKey] + delta));
                applyZoom(tableKey);
            }
        }, { passive: false });
    });
}

function zoomIn(tableId) {
    zoomLevels[tableId] = Math.min(3, zoomLevels[tableId] + 0.15);
    applyZoom(tableId);
}

function zoomOut(tableId) {
    zoomLevels[tableId] = Math.max(0.3, zoomLevels[tableId] - 0.15);
    applyZoom(tableId);
}

function zoomReset(tableId) {
    zoomLevels[tableId] = 1;
    applyZoom(tableId);
}

function applyZoom(tableId) {
    const wrapper = document.getElementById(tableId + 'Wrapper');
    if (!wrapper) return;
    const inner = wrapper.querySelector('.table-inner');
    if (inner) {
        inner.style.zoom = zoomLevels[tableId];
    }
}

// ============ TABLE 1: Fixed/Editable Table ============
function renderTable1() {
    const wrapper = document.getElementById('table1Wrapper');
    wrapper.innerHTML = '';
    const inner = document.createElement('div');
    inner.className = 'table-inner';
    const table = document.createElement('table');
    table.id = 'table1';

    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const rowNumTh = document.createElement('th');
    rowNumTh.textContent = '0';
    rowNumTh.className = 'row-number';
    headerRow.appendChild(rowNumTh);

    headers.forEach((h) => {
        const th = document.createElement('th');
        th.textContent = h;
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    tableData.forEach((row, ri) => {
        const tr = document.createElement('tr');
        const rowNumTd = document.createElement('td');
        rowNumTd.className = 'row-number';
        rowNumTd.textContent = getRowLabel(ri);
        tr.appendChild(rowNumTd);

        row.forEach((cell, ci) => {
            const td = document.createElement('td');
            td.textContent = cell;
            td.className = 'editable';
            td.onclick = () => editCell(ri, ci, td);
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    inner.appendChild(table);
    wrapper.appendChild(inner);
    if (typeof renderBkBreakTable === 'function') renderBkBreakTable();
    renderAdditionTable();
}

// ============ ADDITION TABLE ============
// Each source cell is split into three pair sums: front, back, and gap.
// Sums are reduced to their units digit (modulo 10).
function getAdditionPairDigit(firstDigit, secondDigit) {
    return String((Number(firstDigit) + Number(secondDigit)) % 10);
}

// Independent search state for the Addition table only.
let additionSearch = { mode: null, numbers: [] };
let additionMixEnabled = false;
const ADDITION_SEARCH_COLORS = ['#FFFF00', '#00FF00', '#FF1744'];

function getAdditionParts(value) {
    const digits = String(value ?? '').trim();
    if (!/^\d{3}$/.test(digits)) return null;
    return { front: getAdditionPairDigit(digits[0], digits[1]), back: getAdditionPairDigit(digits[1], digits[2]), gap: getAdditionPairDigit(digits[0], digits[2]) };
}

function setupAdditionSearch() {
    const input = document.getElementById('additionSearchInput');
    const controls = document.getElementById('additionSearchButtons');
    const clear = document.getElementById('additionSearchClear');
    const mixToggle = document.getElementById('additionMixToggle');
    if (!input || !controls || !clear || !mixToggle || controls.dataset.ready === 'true') return;
    controls.dataset.ready = 'true';
    mixToggle.setAttribute('aria-pressed', String(additionMixEnabled));
    mixToggle.classList.toggle('is-active', additionMixEnabled);
    mixToggle.addEventListener('click', () => {
        additionMixEnabled = !additionMixEnabled;
        mixToggle.setAttribute('aria-pressed', String(additionMixEnabled));
        mixToggle.classList.toggle('is-active', additionMixEnabled);
        clearColorMapGapSearch();
        renderAdditionTable();
        renderColorMapTable();
        setAdditionSearchStatus(additionSearch.mode
            ? (additionMixEnabled ? 'ရောရာ ဖွင့်ထားသည်။ မူလကိုက်ညီမှုများနှင့် ပေါင်းလဒ်တူညီသော Cell များကိုပါ ဖော်ပြထားသည်။' : 'ရောရာ ပိတ်ထားသည်။ မူလကိုက်ညီမှုများကိုသာ ဖော်ပြထားသည်။')
            : (additionMixEnabled ? 'ရောရာ ဖွင့်ထားသည်။ Search ခလုတ်တစ်ခုကို ရွေးပါ။' : 'ရောရာ ပိတ်ထားသည်။'));
    });
    controls.querySelectorAll('button[data-addition-mode]').forEach(button => {
        button.addEventListener('click', () => {
            const tokens = input.value.trim().split(/[\s,;]+/).filter(Boolean);
            if (!tokens.length || tokens.length > 3 || tokens.some(token => !/^\d{3}$/.test(token))) {
                setAdditionSearchStatus('ဂဏန်း ၃ လုံးပါ Number ကို ၁ ခုမှ ၃ ခုအထိသာ ထည့်ပါ။ ဥပမာ 234, 567, 891');
                return;
            }
            additionSearch = { mode: button.dataset.additionMode, numbers: tokens.map((number, index) => ({ number, parts: getAdditionParts(number), color: ADDITION_SEARCH_COLORS[index] })) };
            clearColorMapGapSearch();
            renderAdditionTable();
            renderColorMapTable();
            const names = { frontBack: 'ရှေ့ + နောက်', frontGap: 'ရှေ့ + ဂွ', backGap: 'နောက် + ဂွ', all: 'ရှေ့ + နောက် + ဂွ' };
            setAdditionSearchStatus(names[additionSearch.mode] + ' ဖြင့် ' + tokens.length + ' ခုကို သီးခြားရှာထားသည်။ အရောင်များ: အဝါ၊ အစိမ်း၊ အနီ။');
        });
    });
    clear.addEventListener('click', () => {
        additionSearch = { mode: null, numbers: [] };
        additionMixEnabled = false;
        mixToggle.setAttribute('aria-pressed', 'false');
        mixToggle.classList.remove('is-active');
        input.value = '';
        clearColorMapGapSearch();
        renderAdditionTable();
        renderColorMapTable();
        setAdditionSearchStatus('ရှာဖွေမှုနှင့် ရောရာကို ရှင်းလင်းပြီးပါပြီ။');
    });
}

function setAdditionSearchStatus(message) { const status = document.getElementById('additionSearchStatus'); if (status) status.textContent = message; }

function getAdditionSearchColors(value) {
    const parts = getAdditionParts(value);
    if (!parts || !additionSearch.mode || !additionSearch.numbers.length) return [];
    const keys = additionSearch.mode === 'frontBack' ? ['front', 'back'] : additionSearch.mode === 'frontGap' ? ['front', 'gap'] : additionSearch.mode === 'backGap' ? ['back', 'gap'] : ['front', 'back', 'gap'];
    return additionSearch.numbers.filter(item => {
        const exactMatch = keys.every(key => parts[key] === item.parts[key]);
        if (exactMatch || !additionMixEnabled) return exactMatch;
        const targetSum = keys.reduce((sum, key) => sum + Number(item.parts[key]), 0) % 10;
        const cellSum = keys.reduce((sum, key) => sum + Number(parts[key]), 0) % 10;
        return cellSum === targetSum;
    }).map(item => item.color);
}
function renderAdditionTable() {
    const wrapper = document.getElementById('additionTableWrapper');
    if (!wrapper || typeof tableData === 'undefined' || typeof headers === 'undefined') return;

    const inner = document.createElement('div');
    inner.className = 'table-inner';
    const table = document.createElement('table');
    table.id = 'additionTable';

    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const corner = document.createElement('th');
    corner.textContent = '0';
    corner.className = 'row-number';
    headerRow.appendChild(corner);
    headers.forEach(header => {
        const th = document.createElement('th');
        th.textContent = header;
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    tableData.forEach((row, rowIndex) => {
        const tr = document.createElement('tr');
        const rowNumber = document.createElement('td');
        rowNumber.className = 'row-number';
        rowNumber.textContent = getRowLabel(rowIndex);
        tr.appendChild(rowNumber);

        row.forEach(value => {
            const td = document.createElement('td');
            td.className = 'addition-cell';
            const matchColors = getAdditionSearchColors(value);
            if (matchColors.length === 1) {
                td.style.setProperty('background', matchColors[0], 'important');
                td.style.setProperty('background-color', matchColors[0], 'important');
                td.style.setProperty('background-image', 'none', 'important');
                td.style.setProperty('color', '#000000', 'important');
                td.style.setProperty('color-scheme', 'only light');
                td.style.setProperty('forced-color-adjust', 'none');
                td.style.setProperty('filter', 'none');
                td.style.setProperty('opacity', '1');
                td.classList.add('addition-search-match');
            } else if (matchColors.length > 1) {
                const stops = matchColors.map((color, index) => {
                    const start = (index / matchColors.length) * 100;
                    const end = ((index + 1) / matchColors.length) * 100;
                    return color + ' ' + start + '% ' + end + '%';
                }).join(', ');
                td.style.setProperty('background-color', '#FFFFFF', 'important');
                td.style.setProperty('background-image', 'linear-gradient(135deg, ' + stops + ')', 'important');
                td.style.setProperty('background-repeat', 'no-repeat');
                td.style.setProperty('color', '#000000', 'important');
                td.style.setProperty('color-scheme', 'only light');
                td.style.setProperty('forced-color-adjust', 'none');
                td.style.setProperty('filter', 'none');
                td.style.setProperty('opacity', '1');
                td.classList.add('addition-search-match', 'addition-search-multi-match');
                td.title = 'Number များစွာ၏ အရောင် ကိုက်ညီမှု';
            }
            const digits = String(value ?? '').trim();
            if (/^\d{3}$/.test(digits)) {
                const front = getAdditionPairDigit(digits[0], digits[1]);
                const back = getAdditionPairDigit(digits[1], digits[2]);
                const gap = getAdditionPairDigit(digits[0], digits[2]);
                const pinkKeys = additionSearch.mode === 'frontBack' ? ['front', 'back'] :
                    additionSearch.mode === 'frontGap' ? ['front', 'gap'] :
                    additionSearch.mode === 'backGap' ? ['back', 'gap'] :
                    additionSearch.mode === 'all' ? ['front', 'back', 'gap'] : [];
                const isSearchMatch = matchColors.length > 0;
                [
                    { key: 'front', label: 'ရှေ့ ' + front },
                    { key: 'back', label: 'နောက် ' + back },
                    { key: 'gap', label: 'ဂွ ' + gap }
                ].forEach(item => {
                    const line = document.createElement('span');
                    line.textContent = item.label;
                    if (isSearchMatch && pinkKeys.includes(item.key)) {
                        line.classList.add('addition-search-pink-label');
                    }
                    td.appendChild(line);
                });

                // Show the exact source number from the Fixed Table beneath its three sums.
                const sourceNumber = document.createElement('span');
                sourceNumber.className = 'addition-source-number';
                sourceNumber.textContent = digits;
                td.appendChild(sourceNumber);
            } else {
                td.textContent = digits;
            }
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    inner.appendChild(table);
    wrapper.replaceChildren(inner);
}

function renderColorMapTable() {
    const wrapper = document.getElementById('colorMapWrapper');
    if (!wrapper) return;

    const paletteMatchingNumbers = activeColorSearch ? new Set(activeColorSearch.numbers) : null;
    if (activeColorSearch) activeColorSearch.foundCells = [];
    const numberSearchEntries = colorMapNumberSearch.entries || [];
    numberSearchEntries.forEach(entry => { entry.foundCells = 0; });

    const table = document.createElement('table');
    const thead = document.createElement('thead');
    const hr = document.createElement('tr');
    const corner = document.createElement('th');
    corner.textContent = '0';
    corner.className = 'row-number';
    hr.appendChild(corner);
    headers.forEach(h => {
        const th = document.createElement('th');
        th.textContent = h;
        hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    let paletteFoundCellCount = 0;
    tableData.forEach((row, ri) => {
        const tr = document.createElement('tr');
        const rowNumber = document.createElement('td');
        rowNumber.className = 'row-number';
        rowNumber.textContent = getRowLabel(ri);
        tr.appendChild(rowNumber);

        row.forEach((value, ci) => {
            const td = document.createElement('td');
            td.dataset.colorMapRow = String(ri);
            td.dataset.colorMapCol = String(ci);
            td.textContent = value;
            const cellValue = String(value).trim();
            const normalizedValue = /^\d{1,3}$/.test(cellValue) ? cellValue.padStart(3, '0') : cellValue;
            const highlights = [];

            if (activeColorSearch && paletteMatchingNumbers.has(normalizedValue)) {
                highlights.push({
                    color: activeColorSearch.hexColor,
                    label: activeColorSearch.label
                });
                activeColorSearch.foundCells.push({
                    number: normalizedValue,
                    row: getRowLabel(ri),
                    column: String(headers[ci] ?? ''),
                    headerColor: '#375a7f'
                });
                paletteFoundCellCount++;
            }

            numberSearchEntries.forEach(entry => {
                if (entry.matchSet && entry.matchSet.has(normalizedValue)) {
                    highlights.push({
                        color: entry.hexColor,
                        label: entry.number + ' exact color pattern'
                    });
                    entry.foundCells++;
                }
            });

            if (highlights.length === 1) {
                td.style.setProperty('background-color', highlights[0].color, 'important');
                td.style.setProperty('background-image', 'none', 'important');
                td.style.setProperty('color', getReadableTextColor(highlights[0].color), 'important');
                td.style.setProperty('border', '2px solid ' + highlights[0].color, 'important');
                td.style.setProperty('color-scheme', 'only light');
                td.style.setProperty('forced-color-adjust', 'none');
                td.style.setProperty('filter', 'none');
                td.style.setProperty('opacity', '1');
            } else if (highlights.length > 1) {
                const stops = highlights.map((item, index) => {
                    const from = (index / highlights.length) * 100;
                    const to = ((index + 1) / highlights.length) * 100;
                    return item.color + ' ' + from + '% ' + to + '%';
                }).join(', ');
                td.style.setProperty('background-color', '#FFFFFF', 'important');
                td.style.setProperty('background-image', 'linear-gradient(135deg, ' + stops + ')', 'important');
                td.style.setProperty('color', '#000000', 'important');
                td.style.setProperty('border', '2px solid #222222', 'important');
                td.style.setProperty('color-scheme', 'only light');
                td.style.setProperty('forced-color-adjust', 'none');
                td.style.setProperty('filter', 'none');
                td.style.setProperty('opacity', '1');
            }

            if (highlights.length) {
                td.style.fontWeight = 'bold';
                td.title = normalizedValue + ' — ' + highlights.map(item => item.label).join(' | ');
            }
            if (activeColorMapGapGroup !== null && colorMapGapGroups[activeColorMapGapGroup]) {
                const selected = colorMapGapGroups[activeColorMapGapGroup];
                const groupPoints = selected.points || [selected.yellow, selected.green, selected.red, selected.blue];
                const isGroupCell = groupPoints.some(cell => cell.row === ri && cell.col === ci);
                td.style.opacity = isGroupCell ? '1' : '0.32';
                if (isGroupCell) td.style.outline = '3px solid #087CFF';
            }
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    renderColorSummary();
    const infoBlocks = [];
    if (activeColorSearch) {
        const paletteInfo = document.createElement('div');
        paletteInfo.className = 'color-search-info';
        paletteInfo.textContent = activeColorSearch.label + ' | Matching numbers: ' +
            activeColorSearch.numbers.length + ' | Found in Color map table: ' +
            paletteFoundCellCount + ' cells';
        infoBlocks.push(paletteInfo);
    }
    if (numberSearchEntries.length) {
        const numberInfo = document.createElement('div');
        numberInfo.className = 'color-search-info color-map-number-info';
        numberInfo.textContent = numberSearchEntries.map(entry => {
            const colorText = entry.colorDescription || 'Color data မရှိပါ';
            return entry.number + ' [' + colorText + '] → ' +
                entry.matches.length + ' matching numbers / ' + entry.foundCells + ' cells';
        }).join('  |  ');
        infoBlocks.push(numberInfo);
    }
    wrapper.replaceChildren(...infoBlocks, table);
    drawColorMapGapConnections(wrapper, table);
}


const COLOR_MAP_GAP_GROUP_COLORS = ['#FFFF00', '#00FF00', '#FF0000'];

// Gap counts row positions traversed. Crossing a column boundary does not
// add a gap: the remaining rows in the current column plus rows reached in
// the next column determine the distance.
function getColorMapRowTraversalGap(from, to, direction) {
    const rowCount = tableData.length;
    if (!rowCount) return null;
    if (direction === 'forward') {
        if (to.col < from.col) return null;
        if (to.col === from.col) return to.row > from.row ? to.row - from.row : null;
        return (rowCount - from.row - 1) + (to.col - from.col - 1) * rowCount + (to.row + 1);
    }
    if (to.col > from.col) return null;
    if (to.col === from.col) return to.row < from.row ? from.row - to.row : null;
    // Reverse of the forward traversal: after reaching the left edge
    // of the current column, enter each earlier column from its bottom row.
    return from.row + (from.col - to.col - 1) * rowCount + (rowCount - to.row);
}

function getAdditionGapMatchSets() {
    if (!additionSearch.mode || !Array.isArray(additionSearch.numbers) || additionSearch.numbers.length !== 3) return null;
    if (additionMixEnabled && additionSearch.mode === 'all') return null;
    const keys = additionSearch.mode === 'frontBack' ? ['front', 'back'] :
        additionSearch.mode === 'frontGap' ? ['front', 'gap'] :
        additionSearch.mode === 'backGap' ? ['back', 'gap'] : ['front', 'back', 'gap'];
    return additionSearch.numbers.map(target => {
        const targetSum = keys.reduce((sum, key) => sum + Number(target.parts[key]), 0) % 10;
        const matches = new Set();
        for (let number = 0; number <= 999; number++) {
            const normalized = String(number).padStart(3, '0');
            const parts = getAdditionParts(normalized);
            const exactMatch = keys.every(key => parts[key] === target.parts[key]);
            const mixedMatch = additionMixEnabled &&
                keys.reduce((sum, key) => sum + Number(parts[key]), 0) % 10 === targetSum;
            if (exactMatch || mixedMatch) matches.add(normalized);
        }
        return matches;
    });
}

function getColorMapGapCells() {
    // The directional gap search is driven exclusively by the three pairs
    // entered in the Color Map search bar (yellow, green, red).
    const entries = colorMapNumberSearch && colorMapNumberSearch.entries;
    if (!Array.isArray(entries) || entries.length !== 3 ||
        entries.some(entry => !(entry.matchSet instanceof Set))) return null;
    const cells = [[], [], []];
    tableData.forEach((row, ri) => row.forEach((value, ci) => {
        const normalized = String(value ?? '').trim().padStart(3, '0');
        entries.forEach((entry, index) => {
            if (entry.matchSet.has(normalized)) {
                cells[index].push({ row: ri, col: ci, number: normalized });
            }
        });
    }));
    return cells;
}

function getColorMapCellAfterGap(from, gap, direction, leftBoundary, rightBoundary) {
    const rowCount = tableData.length;
    if (!rowCount || !from || !Number.isFinite(gap) || gap <= 0) return null;
    const startIndex = from.col * rowCount + from.row;
    const targetIndex = startIndex + (direction === 'forward' ? gap : -gap);
    const targetCol = Math.floor(targetIndex / rowCount);
    const targetRow = targetIndex % rowCount;
    if (targetIndex < 0 || targetCol < leftBoundary || targetCol > rightBoundary ||
        targetRow < 0 || targetRow >= rowCount) return null;
    const value = tableData[targetRow] && tableData[targetRow][targetCol];
    if (value === undefined || value === null || String(value).trim() === '') return null;
    return { row: targetRow, col: targetCol, number: String(value).trim().padStart(3, '0') };
}

function findColorMapGapGroups(direction) {
    const groups = [];
    const cells = getColorMapGapCells();
    if (!cells) return groups;

    const column69Index = headers.findIndex(header => String(header).trim() === '69');
    const latestColumnIndex = headers.length - 1;
    if (column69Index < 0 || latestColumnIndex < 0) return groups;

    const leftBoundary = Math.min(column69Index, latestColumnIndex);
    const rightBoundary = Math.max(column69Index, latestColumnIndex);
    const inRange = cell => cell && cell.col >= leftBoundary && cell.col <= rightBoundary;
    const scanOrder = (a, b) => direction === 'forward'
        ? a.col - b.col || a.row - b.row
        : b.col - a.col || b.row - a.row;
    const key = cell => cell.row + ':' + cell.col;
    const windows = [];
    const seen = new Set();

    cells[0].filter(inRange).slice().sort(scanOrder).forEach(yellow => {
        cells[1].filter(inRange)
            .map(green => ({ green, gap: getColorMapRowTraversalGap(yellow, green, direction) }))
            .filter(item => item.gap !== null && item.gap > 0)
            .sort((a, b) => scanOrder(a.green, b.green))
            .forEach(({ green, gap }) => {
                cells[2].filter(inRange)
                    .filter(red => getColorMapRowTraversalGap(green, red, direction) === gap)
                    .sort(scanOrder)
                    .forEach(red => {
                        const blue = getColorMapCellAfterGap(red, gap, direction, leftBoundary, rightBoundary);
                        if (!blue) return;
                        const signature = [yellow, green, red, blue].map(key).join('|') + '|' + gap;
                        if (seen.has(signature)) return;
                        seen.add(signature);
                        windows.push({ yellow, green, red, blue, points: [yellow, green, red, blue], gap, direction });
                    });
            });
    });

    // Join windows when one window's Blue cell is the next window's Yellow.
    // Keep each shared cell once so the report shows one continuous chain.
    const byStart = new Map();
    windows.forEach(window => {
        const startKey = key(window.yellow);
        if (!byStart.has(startKey)) byStart.set(startKey, []);
        byStart.get(startKey).push(window);
    });
    const used = new Set();
    const appendChain = first => {
        const points = [...first.points];
        const segments = [first];
        used.add(first);
        let current = first;
        while (true) {
            const candidates = (byStart.get(key(current.blue)) || [])
                .filter(next => !used.has(next) && next.gap === first.gap && next.direction === first.direction)
                .sort((a, b) => scanOrder(a.green, b.green));
            if (!candidates.length) break;
            const next = candidates[0];
            used.add(next);
            points.push(next.green, next.red, next.blue);
            segments.push(next);
            current = next;
        }
        groups.push({
            yellow: first.yellow,
            green: first.green,
            red: first.red,
            blue: current.blue,
            points,
            segments,
            gap: first.gap,
            direction: first.direction
        });
    };

    windows.filter(window => !windows.some(previous =>
        previous !== window && key(previous.blue) === key(window.yellow) &&
        previous.gap === window.gap && previous.direction === window.direction
    )).forEach(window => {
        if (!used.has(window)) appendChain(window);
    });
    windows.forEach(window => {
        if (!used.has(window)) appendChain(window);
    });
    return groups;
}
function setupColorMapGapSearch() {
    const leftButton = document.getElementById('colorMapGapSearchLeft');
    const rightButton = document.getElementById('colorMapGapSearchRight');
    if (!leftButton || !rightButton || leftButton.dataset.ready === 'true') return;
    leftButton.dataset.ready = 'true';
    rightButton.dataset.ready = 'true';
    leftButton.addEventListener('click', () => runColorMapGapSearch('forward'));
    rightButton.addEventListener('click', () => runColorMapGapSearch('backward'));
}

function runColorMapGapSearch(direction) {
    const entries = colorMapNumberSearch && colorMapNumberSearch.entries;
    if (!Array.isArray(entries) || entries.length !== 3 ||
        entries.some(entry => !(entry.matchSet instanceof Set))) {
        clearColorMapGapSearch();
        renderColorMapTable();
        setColorMapGapStatus('Color Map Search Bar တွင် Number ၃ ခု ထည့်ပြီး Search လုပ်ပါ။ ထို့နောက် ဘယ်/ညာ ခလုတ်ကို နှိပ်ပါ။');
        return;
    }
    colorMapGapDirection = direction;
    document.getElementById('colorMapGapSearchLeft')?.classList.toggle('is-active', direction === 'forward');
    document.getElementById('colorMapGapSearchRight')?.classList.toggle('is-active', direction === 'backward');
    colorMapGapGroups = findColorMapGapGroups(direction);
    activeColorMapGapGroup = null;
    renderColorMapGapGroupList();
    renderColorMapTable();
    setColorMapGapStatus(colorMapGapGroups.length
        ? colorMapGapGroups.length + ' Groups တွေ့ရှိသည်။ Group တစ်ခုကိုနှိပ်ပြီး Yellow → Green → Red → Blue ဆက်စပ် Cell အားလုံးကို ကြည့်နိုင်သည်။'
        : 'တူညီသော Row Gap ရှိသည့် Yellow → Green → Red → Blue Group မတွေ့ပါ။');
}
function clearColorMapGapSearch() {
    colorMapGapGroups = [];
    activeColorMapGapGroup = null;
    colorMapGapDirection = null;
    document.getElementById('colorMapGapSearchLeft')?.classList.remove('is-active');
    document.getElementById('colorMapGapSearchRight')?.classList.remove('is-active');
    renderColorMapGapGroupList();
    setColorMapGapStatus('');
}

function setColorMapGapStatus(message) {
    const status = document.getElementById('colorMapGapStatus');
    if (status) status.textContent = message;
}

function renderColorMapGapGroupList() {
    const host = document.getElementById('colorMapGapGroups');
    if (!host) return;
    host.replaceChildren();
    colorMapGapGroups.forEach((group, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'color-map-gap-group' + (activeColorMapGapGroup === index ? ' is-active' : '');
        button.textContent = 'Group ' + (index + 1) + ' · ' + group.gap + ' Gap · ' + (group.points || [group.yellow, group.green, group.red, group.blue]).map(point => point.number).join(' → ');
        button.setAttribute('aria-pressed', String(activeColorMapGapGroup === index));
        button.addEventListener('click', () => {
            activeColorMapGapGroup = activeColorMapGapGroup === index ? null : index;
            renderColorMapGapGroupList();
            renderColorMapTable();
        });
        host.appendChild(button);
    });
}

function drawColorMapGapConnections(wrapper, table) {
    const old = wrapper.querySelector('.color-map-gap-lines');
    if (old) old.remove();
    const groups = activeColorMapGapGroup === null
        ? colorMapGapGroups
        : (colorMapGapGroups[activeColorMapGapGroup] ? [colorMapGapGroups[activeColorMapGapGroup]] : []);
    if (!groups.length) return;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.classList.add('color-map-gap-lines');
    const width = Math.max(wrapper.scrollWidth, table.scrollWidth);
    const height = Math.max(wrapper.scrollHeight, table.scrollHeight);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    const wrapperRect = wrapper.getBoundingClientRect();
    const point = cell => {
        const node = table.querySelector('td[data-color-map-row="' + cell.row + '"][data-color-map-col="' + cell.col + '"]');
        if (!node) return null;
        const rect = node.getBoundingClientRect();
        return {
            x: rect.left - wrapperRect.left + wrapper.scrollLeft + rect.width / 2,
            y: rect.top - wrapperRect.top + wrapper.scrollTop + rect.height / 2
        };
    };
    groups.forEach(group => {
        const groupPoints = group.points || [group.yellow, group.green, group.red, group.blue];
        const coordinates = groupPoints.map(point);
        if (coordinates.some(item => !item)) return;
        coordinates.slice(1).forEach((end, index) => {
            const start = coordinates[index];
            const line = document.createElementNS(svgNS, 'line');
            line.setAttribute('x1', String(start.x));
            line.setAttribute('y1', String(start.y));
            line.setAttribute('x2', String(end.x));
            line.setAttribute('y2', String(end.y));
            line.setAttribute('stroke', '#087CFF');
            line.setAttribute('stroke-width', activeColorMapGapGroup === null ? '2.5' : '4');
            line.setAttribute('stroke-linecap', 'round');
            svg.appendChild(line);
        });
    });
    wrapper.appendChild(svg);
}

// Back-zero Color Map search groups. These groups are intentionally used
// only by the Color Map number-search bar while နောက် 0 is ON.
const BACK_ZERO_COLOR_MAP_SEARCH_GROUPS = {
    '019': ['019'],
    '109': ['109'],
    '209': ['209', '189'],
    '309': ['309', '289', '178'],
    '409': ['409', '589', '478', '367', '256', '145'],
    '509': ['509', '489', '378', '267', '156'],
    '609': ['609', '589', '478', '367', '258', '145'],
    '709': ['709', '689', '578', '467', '356', '245', '134'],
    '809': ['809', '789', '678', '567', '456', '345', '234', '123']
};

function getColorMapExactMatches(referenceNumber) {
    const searchNumber = String(referenceNumber).padStart(3, '0');
    const target = getColorDrivingPattern(Number(referenceNumber));
    const shapeOrders = COLOR_DRIVING_ORDERS;
    const shapeLabels = { diamond: 'Diamond', star: 'Star', vertical: 'Stick' };
    const descriptions = Object.keys(shapeOrders).map(shape => {
        const colors = shapeOrders[shape].filter((_, index) =>
            (target[shape] & (1 << index)) !== 0
        );
        return shapeLabels[shape] + ': ' + (colors.length ? colors.join('/') : '—');
    });
    const hasColorData = Object.keys(target).some(shape => target[shape] !== 0);
    if (!hasColorData) {
        return { matches: [], colorDescription: descriptions.join(' · '), hasColorData: false };
    }

    // In back-zero mode, any permutation of a configured search key
    // must resolve to the same related-number group. If multiple configured
    // keys share the same digits (for example 019 and 109), combine their
    // related results so no matching permutation is missed.
    if (colorDrivingZeroMode === 'back') {
        const permutationKey = value => String(value).padStart(3, '0').split('').sort().join('');
        const searchKey = permutationKey(searchNumber);
        const relatedNumbers = [];
        Object.entries(BACK_ZERO_COLOR_MAP_SEARCH_GROUPS).forEach(([key, group]) => {
            if (permutationKey(key) === searchKey) relatedNumbers.push(...group);
        });
        if (relatedNumbers.length) {
            return {
                matches: [...new Set(relatedNumbers)],
                colorDescription: descriptions.join(' · '),
                hasColorData: true
            };
        }
    }

    const matches = [];
    for (let number = 0; number <= 999; number++) {
        const pattern = getColorDrivingPattern(number);
        if (pattern.diamond === target.diamond &&
            pattern.star === target.star &&
            pattern.vertical === target.vertical) {
            matches.push(String(number).padStart(3, '0'));
        }
    }
    return {
        matches,
        colorDescription: descriptions.join(' · '),
        hasColorData: true
    };
}

function parseColorMapNumberSearchInput(value) {
    const raw = String(value ?? '').trim();
    if (!raw) return { error: 'ဂဏန်း ၃ လုံးပါ Number ၁ ခုမှ ၃ ခုအထိ ထည့်ပါ။' };

    let tokens = raw.split(/[\s,;]+/).filter(Boolean);
    if (tokens.length === 1 && /^\d{6}$|^\d{9}$/.test(tokens[0])) {
        tokens = tokens[0].match(/\d{3}/g) || [];
    }
    if (tokens.length < 1 || tokens.length > 3 || tokens.some(token => !/^\d{3}$/.test(token))) {
        return { error: 'ဂဏန်း ၃ လုံးပါ Number ကို ၁ ခုမှ ၃ ခုအထိ ထည့်ပါ။ ဥပမာ 895, 123, 456' };
    }
    return { numbers: tokens };
}

function setupColorMapNumberSearch() {
    const input = document.getElementById('colorMapNumberSearchInput');
    const searchButton = document.getElementById('colorMapNumberSearchButton');
    const clearButton = document.getElementById('colorMapNumberSearchClear');
    if (!input || !searchButton || !clearButton || input.dataset.ready === 'true') return;
    input.dataset.ready = 'true';

    searchButton.addEventListener('click', performColorMapNumberSearch);
    input.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
            event.preventDefault();
            performColorMapNumberSearch();
        }
    });
    clearButton.addEventListener('click', () => {
        input.value = '';
        colorMapNumberSearch = { entries: [] };
        clearColorMapGapSearch();
        setColorMapNumberSearchStatus('');
        renderColorMapTable();
    });
}

function setupColorMapZeroModeToggle() {
    const button = document.getElementById('colorMapZeroModeToggle');
    if (!button || button.dataset.ready === 'true') return;
    button.dataset.ready = 'true';

    const updateLabel = () => {
        const isBackMode = colorDrivingZeroMode === 'back';
        button.textContent = 'နောက် 0: ' + (isBackMode ? 'ON' : 'OFF');
        button.setAttribute('aria-pressed', isBackMode ? 'true' : 'false');
        button.classList.toggle('is-active', isBackMode);
    };
    updateLabel();

    button.addEventListener('click', () => {
        colorDrivingZeroMode = colorDrivingZeroMode === 'back' ? 'front' : 'back';
        colorMapGapGroups = [];
        activeColorMapGapGroup = null;
        colorMapGapDirection = null;
        renderColorMapGapGroupList();
        setColorMapGapStatus('နောက် 0 Mode ပြောင်းသွားသောကြောင့် Gap ရှာဖွေမှုကို ပြန်လုပ်ပါ။');
        updateLabel();

        if (activeColorSearch) {
            const selections = activeColorSearch.selections || selectedColorFilters;
            activeColorSearch.numbers = getColorDrivingMatches(selections);
        }

        colorMapNumberSearch.entries = (colorMapNumberSearch.entries || []).map(entry => {
            const result = getColorMapExactMatches(entry.number);
            return {
                ...entry,
                matches: result.matches,
                matchSet: new Set(result.matches),
                colorDescription: result.colorDescription,
                hasColorData: result.hasColorData,
                foundCells: 0
            };
        });

        if (colorMapNumberSearch.entries.length) {
            const missing = colorMapNumberSearch.entries
                .filter(entry => !entry.hasColorData)
                .map(entry => entry.number);
            setColorMapNumberSearchStatus(
                'Mode ပြောင်းပြီး ပြန်တွက်ထားသည်။ ' +
                (missing.length ? 'Color data မရှိသော Number: ' + missing.join(', ') + '။' : '')
            );
        }
        renderColorMapTable();
    });
}

function setColorMapNumberSearchStatus(message) {
    const status = document.getElementById('colorMapNumberSearchStatus');
    if (status) status.textContent = message;
}

function performColorMapNumberSearch() {
    const input = document.getElementById('colorMapNumberSearchInput');
    if (!input) return;
    const parsed = parseColorMapNumberSearchInput(input.value);
    if (parsed.error) {
        setColorMapNumberSearchStatus(parsed.error);
        return;
    }

    colorMapGapGroups = [];
    activeColorMapGapGroup = null;
    colorMapGapDirection = null;
    renderColorMapGapGroupList();
    setColorMapGapStatus('');
    colorMapNumberSearch = {
        entries: parsed.numbers.map((number, index) => {
            const result = getColorMapExactMatches(number);
            return {
                number,
                matches: result.matches,
                matchSet: new Set(result.matches),
                colorDescription: result.colorDescription,
                hasColorData: result.hasColorData,
                hexColor: COLOR_MAP_NUMBER_HIGHLIGHT_COLORS[index],
                foundCells: 0
            };
        })
    };
    const noColorNumbers = colorMapNumberSearch.entries
        .filter(entry => !entry.hasColorData)
        .map(entry => entry.number);
    setColorMapNumberSearchStatus(noColorNumbers.length
        ? 'Color data မရှိသော Number: ' + noColorNumbers.join(', ') + '။'
        : 'ရှာဖွေမှု ပြီးပါပြီ။ Pair အစဉ်လိုက် အဝါ၊ အစိမ်း၊ အနီဖြင့် ဖော်ပြထားသည်။');
    renderColorMapTable();
}

function editCell(ri, ci, td) {
    const currentVal = tableData[ri][ci];
    const input = document.createElement('input');
    input.type = 'text';
    input.value = currentVal;
    input.style.width = '40px';
    input.style.textAlign = 'center';
    input.style.background = '#0f3460';
    input.style.color = '#fff';
    input.style.border = '1px solid #00d4ff';

    input.onblur = () => {
        let val = input.value.trim();
        if (val !== '') {
            try {
                let num = parseInt(val);
                val = String(num).padStart(3, '0');
            } catch (e) { }
        }
        tableData[ri][ci] = val;
        td.textContent = val;
        renderAdditionTable();
        renderColorMapTable();
        if (typeof renderBkBreakTable === 'function') renderBkBreakTable();
    };

    input.onkeydown = (e) => {
        if (e.key === 'Enter') input.blur();
    };

    td.textContent = '';
    td.appendChild(input);
    input.focus();
}

function addColumn() {
    const newHeader = prompt('Enter new column name:');
    if (newHeader === null) return;
    headers.push(newHeader);
    tableData.forEach(row => row.push('000'));
    renderTable1();
    renderColorMapTable();
    if (searchResults) renderTable2();
    if (searchResults) {
        renderTable3();
        renderTable4();
    }
}

// ============ SEARCH LOGIC ============
function togglePaletteColor(button) {
    const selection = {
        shape: button.dataset.mapType,
        colorName: button.dataset.mapColor,
        hexColor: button.dataset.color,
        symbol: button.dataset.symbol,
        label: button.dataset.mapColor + ' ' +
            (button.dataset.mapType === 'diamond' ? 'Diamond' :
             button.dataset.mapType === 'star' ? 'Star' : 'Vertical')
    };
    // Every palette tap adds a separate selection token, including duplicates.
    // This lets users select the same color/shape more than once.
    selectedColorFilters.push(selection);

    activeColorSearch = null;
    document.getElementById('table2Section').style.display = 'none';
    renderColorMapTable();
    document.querySelectorAll('.color-palette [data-map-type]').forEach(item => {
        const selected = selectedColorFilters.some(value =>
            value.shape === item.dataset.mapType && value.colorName === item.dataset.mapColor
        );
        item.classList.toggle('selected', selected);
        item.setAttribute('aria-pressed', selected ? 'true' : 'false');
    });
    renderColorSelectionBar();
}

function renderColorSelectionBar() {
    const display = document.getElementById('colorSearchTokens');
    const input = document.getElementById('searchInput');
    const clearButton = document.getElementById('clearColorSelection');
    display.replaceChildren();

    if (selectedColorFilters.length === 0) {
        display.hidden = true;
        input.hidden = false;
        clearButton.hidden = true;
        return;
    }

    input.hidden = true;
    display.hidden = false;
    clearButton.hidden = false;

    selectedColorFilters.forEach((selection, index) => {
        const token = document.createElement('span');
        token.className = 'color-search-token';

        const symbol = document.createElement('span');
        symbol.className = 'color-search-token-symbol';
        symbol.textContent = selection.symbol;
        symbol.style.setProperty('color', selection.hexColor, 'important');
        symbol.style.setProperty('-webkit-text-fill-color', selection.hexColor, 'important');
        symbol.setAttribute('aria-hidden', 'true');

        const label = document.createElement('span');
        label.textContent = selection.label;

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'remove-color-token';
        remove.textContent = '×';
        remove.setAttribute('aria-label', 'Remove ' + selection.label);
        remove.addEventListener('click', () => {
            selectedColorFilters.splice(index, 1);
            activeColorSearch = null;
            document.getElementById('table2Section').style.display = 'none';
            renderColorMapTable();
            document.querySelectorAll('.color-palette [data-map-type]').forEach(item => {
                const selected = selectedColorFilters.some(value =>
                    value.shape === item.dataset.mapType && value.colorName === item.dataset.mapColor
                );
                item.classList.toggle('selected', selected);
                item.setAttribute('aria-pressed', selected ? 'true' : 'false');
            });
            renderColorSelectionBar();
        });

        token.append(symbol, label, remove);
        display.appendChild(token);
    });
}

function clearPaletteSelection() {
    selectedColorFilters = [];
    activeColorSearch = null;
    document.getElementById('table2Section').style.display = 'none';
    renderColorMapTable();
    document.querySelectorAll('.color-palette [data-map-type]').forEach(item => {
        item.classList.remove('selected');
        item.setAttribute('aria-pressed', 'false');
    });
    renderColorSelectionBar();
    const heading = document.querySelector('#table2Section h2');
    if (heading) heading.textContent = 'Table-2: Search Bar Results';
}

function performColorPaletteSearch() {
    if (selectedColorFilters.length === 0) return;
    const numbers = getColorDrivingMatches(selectedColorFilters);
    const labels = selectedColorFilters.map(item => item.label);
    activeColorSearch = {
        selections: selectedColorFilters.map(item => ({...item})),
        numbers,
        foundCells: [],
        label: labels.join(' + '),
        hexColor: selectedColorFilters[0].hexColor
    };
    searchResults = null;

    document.getElementById('table3Section').style.display = 'none';
    document.getElementById('table4Section').style.display = 'none';
    document.getElementById('table5Section').style.display = 'none';
    document.getElementById('table6Section').style.display = 'none';

    const heading = document.querySelector('#table2Section h2');
    if (heading) heading.textContent = 'Table-2: Search Bar Results';
    document.getElementById('colorMapSection').style.display = 'block';
    renderColorMapTable();
}

function renderColorSummary() {
    const wrapper = document.getElementById('colorSummaryWrapper');
    const toggle = document.getElementById('colorSummaryToggle');
    if (!wrapper || !toggle) return;

    if (!activeColorSearch) {
        wrapper.hidden = true;
        toggle.hidden = true;
        toggle.textContent = 'Summary ကို ပြရန်';
        wrapper.replaceChildren();
        return;
    }

    toggle.hidden = false;
    const matches = activeColorSearch.foundCells || [];
    const summary = document.createElement('table');
    summary.className = 'color-summary-table';
    const thead = document.createElement('thead');
    const heading = document.createElement('tr');
    ['နံပါတ်', 'Row', 'Column ခေါင်းစဉ်', 'ခေါင်းစဉ်အရောင်'].forEach(label => {
        const th = document.createElement('th');
        th.textContent = label;
        heading.appendChild(th);
    });
    thead.appendChild(heading);
    summary.appendChild(thead);

    const tbody = document.createElement('tbody');
    matches.forEach(item => {
        const tr = document.createElement('tr');
        [item.number, item.row, item.column].forEach(value => {
            const td = document.createElement('td');
            td.textContent = value;
            tr.appendChild(td);
        });
        const colorCell = document.createElement('td');
        const swatch = document.createElement('span');
        swatch.className = 'color-summary-swatch';
        swatch.style.backgroundColor = item.headerColor;
        colorCell.append(swatch, document.createTextNode(' ' + item.headerColor));
        tr.appendChild(colorCell);
        tbody.appendChild(tr);
    });
    summary.appendChild(tbody);
    wrapper.replaceChildren(summary);
    toggle.textContent = wrapper.hidden ? 'Summary ကို ပြရန်' : 'Summary ကို ဖျောက်ရန်';
}

function toggleColorSummary() {
    const wrapper = document.getElementById('colorSummaryWrapper');
    const toggle = document.getElementById('colorSummaryToggle');
    if (!wrapper || !toggle || !activeColorSearch) return;
    wrapper.hidden = !wrapper.hidden;
    toggle.textContent = wrapper.hidden ? 'Summary ကို ပြရန်' : 'Summary ကို ဖျောက်ရန်';
}

function getReadableTextColor(hexColor) {
    const value = String(hexColor || '').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(value)) return '#000';
    const red = parseInt(value.slice(0, 2), 16);
    const green = parseInt(value.slice(2, 4), 16);
    const blue = parseInt(value.slice(4, 6), 16);
    const brightness = (red * 299 + green * 587 + blue * 114) / 1000;
    return brightness < 145 ? '#fff' : '#000';
}

function performSearch() {
    if (selectedColorFilters.length > 0) {
        performColorPaletteSearch();
        return;
    }

    activeColorSearch = null;
    const searchInput = document.getElementById('searchInput');
    const input = searchInput.value.trim().replace(/\s+/g, '');
    const heading = document.querySelector('#table2Section h2');
    if (heading) heading.textContent = 'Table-2: Search Bar Results';
    if (!input) return;

    // Check if it's an All Table search (All=123,456,...)
    const allMatch = input.match(/^all=(.+)$/i);
    if (allMatch) {
        performAllSearch(allMatch[1]);
        return;
    }

    // Check if it's a Probably Table search (Xp=DIGITS)
    const probMatch = input.match(/^(\d+)p=(.+)$/i);
    if (probMatch) {
        performProbablySearch(parseInt(probMatch[1]), probMatch[2]);
        return;
    }

    const parsed = parseSearchInput(input);
    if (!parsed) {
        alert('Invalid format. Use: top134,334,789 or middle245,751,359 or last356,280,103 or 0p=246');
        return;
    }

    const { position, numbers } = parsed;

    searchResults = {
        position: position,
        highlights: []
    };

    const colors = ['yellow', 'green', 'red'];

    for (let i = 0; i < numbers.length && i < 3; i++) {
        const digits = numbers[i].split('').map(Number);
        const squares = findSquares(position, digits);
        searchResults.highlights.push({
            color: colors[i],
            digits: digits,
            squares: squares
        });
    }

    document.getElementById('table2Section').style.display = 'block';
    document.getElementById('table3Section').style.display = 'block';
    document.getElementById('table4Section').style.display = 'block';
    document.getElementById('table5Section').style.display = 'none';

    renderTable2();
    renderTable3();
    renderTable4();
}

function parseSearchInput(input) {
    let position = '';
    let rest = '';

    if (input.toLowerCase().startsWith('top')) {
        position = 'top';
        rest = input.substring(3);
    } else if (input.toLowerCase().startsWith('middle')) {
        position = 'middle';
        rest = input.substring(6);
    } else if (input.toLowerCase().startsWith('last')) {
        position = 'last';
        rest = input.substring(4);
    } else {
        return null;
    }

    // A top/middle/last search is exactly three triples: yellow, green, red.
    // If more are entered, keep only the first three valid triples.
    const numbers = rest
        .split(',')
        .map(s => s.trim())
        .filter(s => /^\d{3}$/.test(s))
        .slice(0, 3);
    if (numbers.length === 0) return null;

    return { position, numbers };
}

function getDigitAtPosition(cellValue, position) {
    if (!cellValue || cellValue.length < 3) return -1;
    if (position === 'top') return parseInt(cellValue[0]);
    if (position === 'middle') return parseInt(cellValue[1]);
    if (position === 'last') return parseInt(cellValue[2]);
    return -1;
}

function findSquares(position, digits) {
    const squares = [];
    const numRows = tableData.length;
    const numCols = headers.length;
    const totalCells = numRows * numCols;

    // Order does not matter: 134 == 431 == 413, etc.
    // This applies equally to top, middle, and last searches.
    const target = [...digits].sort().join('');

    for (let startLinear = 0; startLinear <= totalCells - 3; startLinear++) {
        const cells = [0, 1, 2].map(offset => {
            const linear = startLinear + offset;
            const col = Math.floor(linear / numRows);
            const row = linear % numRows;
            return { row, col, value: tableData[row][col] };
        });

        const foundDigits = cells.map(cell =>
            getDigitAtPosition(cell.value, position)
        );

        if (foundDigits.some(digit => digit < 0)) continue;

        const found = [...foundDigits].sort().join('');

        if (found === target) {
            squares.push({
                col: cells[0].col,
                startRow: cells[0].row,
                cells: cells.map(({ row, col }) => ({ row, col }))
            });
        }
    }

    return squares;
}

// ============ TABLE 2: Search Results ============
function renderTable2() {
    const wrapper = document.getElementById('table2Wrapper');
    wrapper.innerHTML = '';
    const inner = document.createElement('div');
    inner.className = 'table-inner';
    const table = document.createElement('table');
    table.id = 'table2';

    const highlightMap = activeColorSearch ? {} : buildHighlightMap();
    const matchingNumbers = activeColorSearch ? new Set(activeColorSearch.numbers) : null;

    if (activeColorSearch) {
        let foundCellCount = 0;
        tableData.forEach(row => row.forEach(cell => {
            const value = String(cell).trim();
            if (/^\d{1,3}$/.test(value) && matchingNumbers.has(value.padStart(3, '0'))) {
                foundCellCount++;
            }
        }));
        const info = document.createElement('div');
        info.className = 'color-search-info';
        info.textContent = activeColorSearch.label + ' | Matching numbers: ' +
            activeColorSearch.numbers.length + ' | Found in Fixed Table: ' + foundCellCount + ' cells';
        inner.appendChild(info);
    }

    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const rowNumTh = document.createElement('th');
    rowNumTh.textContent = '0';
    rowNumTh.className = 'row-number';
    headerRow.appendChild(rowNumTh);

    headers.forEach((h) => {
        const th = document.createElement('th');
        th.textContent = h;
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    tableData.forEach((row, ri) => {
        const tr = document.createElement('tr');
        const rowNumTd = document.createElement('td');
        rowNumTd.className = 'row-number';
        rowNumTd.textContent = getRowLabel(ri);
        tr.appendChild(rowNumTd);

        row.forEach((cell, ci) => {
            const td = document.createElement('td');
            td.textContent = cell;
            const key = `${ri}-${ci}`;
            if (activeColorSearch) {
                const value = String(cell).trim();
                const normalizedValue = /^\d{1,3}$/.test(value) ? value.padStart(3, '0') : value;
                if (matchingNumbers.has(normalizedValue)) {
                    td.style.backgroundColor = activeColorSearch.hexColor;
                    td.style.color = getReadableTextColor(activeColorSearch.hexColor);
                    td.style.fontWeight = 'bold';
                    td.style.border = '2px solid ' + activeColorSearch.hexColor;
                    td.title = normalizedValue + ' — ' + activeColorSearch.label;
                }
            } else {
                const colorsAtCell = highlightMap[key];
                if (colorsAtCell && colorsAtCell.length) {
                    // Keep overlapping Yellow/Green/Red search marks visible.
                    if (colorsAtCell.length === 1) {
                        td.className = `highlight-${colorsAtCell[0]}`;
                    } else {
                        const colorMap = {
                            yellow: '#fbbf24',
                            green: '#22c55e',
                            red: '#ef4444'
                        };
                        const stops = colorsAtCell.map((c, idx) => {
                            const from = (idx * 100) / colorsAtCell.length;
                            const to = ((idx + 1) * 100) / colorsAtCell.length;
                            return `${colorMap[c]} ${from}% ${to}%`;
                        });
                        td.style.background = `linear-gradient(135deg, ${stops.join(', ')})`;
                        td.style.color = '#000';
                        td.style.fontWeight = 'bold';
                    }
                }
            }
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    inner.appendChild(table);
    wrapper.appendChild(inner);
}

function buildHighlightMap() {
    const map = {};
    if (!searchResults) return map;

    // Keep ALL colors that touch the same cell. The old code kept only the
    // first color, which caused Green to appear Yellow and Red to appear Green
    // whenever the 3-row matches overlapped.
    searchResults.highlights.forEach(h => {
        h.squares.forEach(sq => {
            const cells = sq.cells || [
                { row: sq.startRow, col: sq.col },
                { row: sq.startRow + 1, col: sq.col },
                { row: sq.startRow + 2, col: sq.col }
            ];
            cells.forEach(({ row, col }) => {
                const key = `${row}-${col}`;
                if (!map[key]) map[key] = [];
                if (!map[key].includes(h.color)) map[key].push(h.color);
            });
        });
    });

    return map;
}

// ============ TABLE 3: Gap Calculation Left to Right ============
function renderTable3() {
    const wrapper = document.getElementById('table3Wrapper');
    wrapper.innerHTML = '';
    const inner = document.createElement('div');
    inner.className = 'table-inner';
    const table = document.createElement('table');
    table.id = 'table3';

    const connections = calculateGapConnectionsLTR();
    const connectionCells = buildConnectionCellMap(connections);

    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const rowNumTh = document.createElement('th');
    rowNumTh.textContent = '0';
    rowNumTh.className = 'row-number';
    headerRow.appendChild(rowNumTh);

    headers.forEach((h) => {
        const th = document.createElement('th');
        th.textContent = h;
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    tableData.forEach((row, ri) => {
        const tr = document.createElement('tr');
        const rowNumTd = document.createElement('td');
        rowNumTd.className = 'row-number';
        rowNumTd.textContent = getRowLabel(ri);
        tr.appendChild(rowNumTd);

        row.forEach((cell, ci) => {
            const td = document.createElement('td');
            td.textContent = cell;
            td.setAttribute('data-row', ri);
            td.setAttribute('data-col', ci);

            const key = `${ri}-${ci}`;
            if (connectionCells[key]) {
                td.className = `highlight-${connectionCells[key]}`;
            }
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    inner.appendChild(table);
    wrapper.appendChild(inner);

    // Draw blue lines after render
    setTimeout(() => drawConnectionLines(wrapper, table, connections), 200);
}

// ============ TABLE 4: Gap Calculation Right to Left ============
function renderTable4() {
    const wrapper = document.getElementById('table4Wrapper');
    wrapper.innerHTML = '';
    const inner = document.createElement('div');
    inner.className = 'table-inner';
    const table = document.createElement('table');
    table.id = 'table4';

    const connections = calculateGapConnectionsRTL();
    const connectionCells = buildConnectionCellMap(connections);

    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const rowNumTh = document.createElement('th');
    rowNumTh.textContent = '0';
    rowNumTh.className = 'row-number';
    headerRow.appendChild(rowNumTh);

    headers.forEach((h) => {
        const th = document.createElement('th');
        th.textContent = h;
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    tableData.forEach((row, ri) => {
        const tr = document.createElement('tr');
        const rowNumTd = document.createElement('td');
        rowNumTd.className = 'row-number';
        rowNumTd.textContent = getRowLabel(ri);
        tr.appendChild(rowNumTd);

        row.forEach((cell, ci) => {
            const td = document.createElement('td');
            td.textContent = cell;
            td.setAttribute('data-row', ri);
            td.setAttribute('data-col', ci);

            const key = `${ri}-${ci}`;
            if (connectionCells[key]) {
                td.className = `highlight-${connectionCells[key]}`;
            }
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    inner.appendChild(table);
    wrapper.appendChild(inner);

    setTimeout(() => drawConnectionLines(wrapper, table, connections), 200);
}

// ============ GAP CALCULATION: LEFT TO RIGHT ============
// Logic: Start from leftmost column (col 69), scan left to right
// Find yellow first, then find green after it, calculate row gap
// If gap goes beyond 24 rows, continue to next column
// Then find red at same gap from green
// Only show connection if yellow→green gap == green→red gap
function calculateGapConnectionsLTR() {
    if (!searchResults || searchResults.highlights.length < 3) return [];

    const connections = [];
    const yellowSquares = searchResults.highlights[0].squares;
    const greenSquares = searchResults.highlights[1].squares;
    const redSquares = searchResults.highlights[2].squares;
    const numRows = tableData.length; // 24

    // Linear position for LTR: col_index * 24 + startRow
    // This allows gap to span across columns
    yellowSquares.forEach(yellow => {
        const yellowLinear = yellow.col * numRows + yellow.startRow;

        greenSquares.forEach(green => {
            const greenLinear = green.col * numRows + green.startRow;
            const gapYG = greenLinear - yellowLinear;

            if (gapYG <= 0) return; // green must come after yellow

            // Find red at same gap from green
            redSquares.forEach(red => {
                const redLinear = red.col * numRows + red.startRow;
                const gapGR = redLinear - greenLinear;

                if (gapYG === gapGR) {
                    connections.push({
                        yellow: yellow,
                        green: green,
                        red: red,
                        gap: gapYG
                    });
                }
            });
        });
    });

    return connections;
}

// ============ GAP CALCULATION: RIGHT TO LEFT ============
// Logic: Start from rightmost column (col 26), scan right to left
// Same gap logic but reversed direction
function calculateGapConnectionsRTL() {
    if (!searchResults || searchResults.highlights.length < 3) return [];

    const connections = [];
    const yellowSquares = searchResults.highlights[0].squares;
    const greenSquares = searchResults.highlights[1].squares;
    const redSquares = searchResults.highlights[2].squares;
    const numRows = tableData.length; // 24
    const numCols = headers.length;

    // Linear position for RTL: (numCols - 1 - col_index) * 24 + startRow
    // Rightmost column gets position 0, leftmost gets highest position
    yellowSquares.forEach(yellow => {
        const yellowLinear = (numCols - 1 - yellow.col) * numRows + yellow.startRow;

        greenSquares.forEach(green => {
            const greenLinear = (numCols - 1 - green.col) * numRows + green.startRow;
            const gapYG = greenLinear - yellowLinear;

            if (gapYG <= 0) return;

            redSquares.forEach(red => {
                const redLinear = (numCols - 1 - red.col) * numRows + red.startRow;
                const gapGR = redLinear - greenLinear;

                if (gapYG === gapGR) {
                    connections.push({
                        yellow: yellow,
                        green: green,
                        red: red,
                        gap: gapYG
                    });
                }
            });
        });
    });

    return connections;
}

// ============ BUILD CONNECTION CELL MAP ============
// Only cells that are part of valid connections get colored
// If no valid connection, cells stay uncolored (original)
function buildConnectionCellMap(connections) {
    const map = {};

    connections.forEach(conn => {
        [
            ['yellow', conn.yellow],
            ['green', conn.green],
            ['red', conn.red]
        ].forEach(([color, square]) => {
            const cells = square.cells || [
                { row: square.startRow, col: square.col },
                { row: square.startRow + 1, col: square.col },
                { row: square.startRow + 2, col: square.col }
            ];
            cells.forEach(({ row, col }) => {
                map[`${row}-${col}`] = color;
            });
        });
    });

    return map;
}

// ============ DRAW BLUE CONNECTION LINES ============
function drawConnectionLines(wrapper, table, connections) {
    // Remove existing SVG
    const existingSvg = wrapper.querySelector('.svg-overlay');
    if (existingSvg) existingSvg.remove();

    if (connections.length === 0) return;

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('svg-overlay');
    svg.style.position = 'absolute';
    svg.style.top = '0';
    svg.style.left = '0';
    svg.style.width = table.scrollWidth + 'px';
    svg.style.height = table.scrollHeight + 'px';
    svg.style.pointerEvents = 'none';
    svg.style.zIndex = '15';
    svg.setAttribute('width', table.scrollWidth);
    svg.setAttribute('height', table.scrollHeight);

    const tableRect = table.getBoundingClientRect();

    connections.forEach(conn => {
        // Use the middle item of each actual three-cell traversal.
        const middleCell = square => {
            const cells = square.cells || [
                { row: square.startRow, col: square.col },
                { row: square.startRow + 1, col: square.col },
                { row: square.startRow + 2, col: square.col }
            ];
            return getTableCell(table, cells[1].row, cells[1].col);
        };
        const yellowCell = middleCell(conn.yellow);
        const greenCell = middleCell(conn.green);
        const redCell = middleCell(conn.red);

        if (yellowCell && greenCell) {
            svg.appendChild(createSvgLine(yellowCell, greenCell, tableRect));
        }
        if (greenCell && redCell) {
            svg.appendChild(createSvgLine(greenCell, redCell, tableRect));
        }
    });

    wrapper.querySelector('.table-inner').style.position = 'relative';
    wrapper.querySelector('.table-inner').appendChild(svg);
}

function getTableCell(table, rowIdx, colIdx) {
    const rows = table.querySelectorAll('tbody tr');
    if (rowIdx < 0 || rowIdx >= rows.length) return null;
    const cells = rows[rowIdx].querySelectorAll('td');
    // cells[0] is row number, cells[colIdx+1] is the data cell
    if (colIdx + 1 >= cells.length) return null;
    return cells[colIdx + 1];
}

function createSvgLine(cell1, cell2, tableRect) {
    const rect1 = cell1.getBoundingClientRect();
    const rect2 = cell2.getBoundingClientRect();

    const x1 = rect1.left - tableRect.left + rect1.width / 2;
    const y1 = rect1.top - tableRect.top + rect1.height / 2;
    const x2 = rect2.left - tableRect.left + rect2.width / 2;
    const y2 = rect2.top - tableRect.top + rect2.height / 2;

    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    line.setAttribute('stroke', '#007bff');
    line.setAttribute('stroke-width', '3');
    line.setAttribute('stroke-opacity', '0.9');
    line.setAttribute('stroke-linecap', 'round');
    return line;
}

// ============ PROBABLY TABLE ============
// Search format: Xp=DIGITS
// X = gap (0=adjacent rows, 1=1 row gap between each, etc.)
// DIGITS = sequence of digits to find (3-4 digits)
// 0p=246: find 2 in row1, 4 in row2, 6 in row3 (adjacent)
// 1p=246: find 2 in row1, 4 in row3, 6 in row5 (1 row gap)
// Must find ALL digits to show result (if only partial, don't show)
// Column overflow: if rows run out, continue to next column row1

function performProbablySearch(gap, digitsStr) {
    const digits = digitsStr.split('').map(Number);
    if (digits.length < 3 || digits.some(isNaN)) {
        alert('Invalid digits. Use at least 3 digits (e.g. 0p=246 or 1p=4567)');
        return;
    }

    // Hide other tables, show probably table
    document.getElementById('table2Section').style.display = 'none';
    document.getElementById('table3Section').style.display = 'none';
    document.getElementById('table4Section').style.display = 'none';
    document.getElementById('table5Section').style.display = 'block';

    const numRows = tableData.length; // 24
    const numCols = headers.length;
    const totalCells = numRows * numCols;
    const step = gap + 1; // 0p = step 1 (adjacent), 1p = step 2, etc.

    const results = []; // Each result: array of {col, row, digit, cellValue}

    // Scan every starting position (linear: col*24 + row)
    for (let startLinear = 0; startLinear < totalCells; startLinear++) {
        const sequence = [];
        let valid = true;

        for (let d = 0; d < digits.length; d++) {
            const linearPos = startLinear + d * step;
            if (linearPos >= totalCells) {
                valid = false;
                break;
            }

            const col = Math.floor(linearPos / numRows);
            const row = linearPos % numRows;

            if (col >= numCols) {
                valid = false;
                break;
            }

            const cellValue = tableData[row][col];
            if (!cellValue || cellValue.length < 3) {
                valid = false;
                break;
            }

            // Check if digit exists in any position of the 3-digit number
            const cellDigits = cellValue.split('').map(Number);
            if (!cellDigits.includes(digits[d])) {
                valid = false;
                break;
            }

            sequence.push({ col, row, digit: digits[d], cellValue });
        }

        if (valid && sequence.length === digits.length) {
            results.push(sequence);
        }
    }

    renderProbablyTable(results, gap, digits);
}

function renderProbablyTable(results, gap, digits) {
    const inner = document.getElementById('table5Inner');
    inner.innerHTML = '';

    if (results.length === 0) {
        inner.innerHTML = '<p style="color:#fbbf24;padding:20px;">No probably patterns found for this search.</p>';
        return;
    }

    // Build a full table showing all data with highlights and curved arrows
    const numRows = tableData.length;
    const numCols = headers.length;

    // Build highlight map: key = "row-col" => color
    const highlightMap = {};
    const arrowPairs = []; // [{from: {row,col}, to: {row,col}, colorIdx}]

    const pairColors = ['#fbbf24', '#22c55e', '#ef4444', '#3b82f6', '#a855f7', '#f97316', '#06b6d4', '#ec4899'];

    results.forEach((seq, seqIdx) => {
        const colorIdx = seqIdx % pairColors.length;
        seq.forEach((item, itemIdx) => {
            const key = `${item.row}-${item.col}`;
            if (!highlightMap[key]) {
                highlightMap[key] = colorIdx;
            }
            // Draw arrows between consecutive items in the sequence
            if (itemIdx > 0) {
                arrowPairs.push({
                    from: { row: seq[itemIdx - 1].row, col: seq[itemIdx - 1].col },
                    to: { row: item.row, col: item.col },
                    colorIdx: colorIdx
                });
            }
        });
    });

    // Create table
    const table = document.createElement('table');
    table.id = 'probTable';
    table.className = 'data-table';

    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const rowNumTh = document.createElement('th');
    rowNumTh.textContent = '0';
    rowNumTh.className = 'row-number';
    headerRow.appendChild(rowNumTh);

    headers.forEach(h => {
        const th = document.createElement('th');
        th.textContent = h;
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (let ri = 0; ri < numRows; ri++) {
        const tr = document.createElement('tr');
        const rowNumTd = document.createElement('td');
        rowNumTd.className = 'row-number';
        rowNumTd.textContent = getRowLabel(ri);
        tr.appendChild(rowNumTd);

        for (let ci = 0; ci < numCols; ci++) {
            const td = document.createElement('td');
            td.textContent = tableData[ri][ci];
            td.id = `prob-cell-${ri}-${ci}`;

            const key = `${ri}-${ci}`;
            if (highlightMap[key] !== undefined) {
                const cIdx = highlightMap[key];
                td.style.backgroundColor = pairColors[cIdx];
                td.style.color = '#000';
                td.style.fontWeight = 'bold';
            }
            tr.appendChild(td);
        }
        tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    inner.appendChild(table);

    // Info text
    const info = document.createElement('div');
    info.style.padding = '10px';
    info.style.color = '#aaa';
    info.innerHTML = `<strong style="color:#fbbf24">Probably Table</strong> | Gap: ${gap}p | Digits: ${digits.join('')} | Found: ${results.length} pattern(s)`;
    inner.insertBefore(info, table);

    // Draw curved arrows after render
    setTimeout(() => drawProbablyArrows(arrowPairs, table, pairColors), 200);
}

function drawProbablyArrows(arrowPairs, table, pairColors) {
    const inner = document.getElementById('table5Inner');
    if (!inner || !table) return;

    // Remove existing SVG
    const existing = inner.querySelector('.svg-overlay');
    if (existing) existing.remove();

    if (arrowPairs.length === 0) return;

    const w = table.scrollWidth;
    const h = table.scrollHeight;
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.classList.add('svg-overlay');
    svg.style.position = 'absolute';
    svg.style.top = '0';
    svg.style.left = '0';
    svg.style.width = w + 'px';
    svg.style.height = h + 'px';
    svg.style.pointerEvents = 'none';
    svg.style.zIndex = '15';
    svg.setAttribute('width', w);
    svg.setAttribute('height', h);

    // Arrowhead markers
    const defs = document.createElementNS(svgNS, 'defs');
    pairColors.forEach((col, i) => {
        const marker = document.createElementNS(svgNS, 'marker');
        marker.setAttribute('id', 'prob-arr-' + i);
        marker.setAttribute('markerWidth', '8');
        marker.setAttribute('markerHeight', '8');
        marker.setAttribute('refX', '6');
        marker.setAttribute('refY', '3');
        marker.setAttribute('orient', 'auto');
        marker.setAttribute('markerUnits', 'strokeWidth');
        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', 'M0,0 L6,3 L0,6 Z');
        path.setAttribute('fill', col);
        marker.appendChild(path);
        defs.appendChild(marker);
    });
    svg.appendChild(defs);

    const tableRect = table.getBoundingClientRect();

    arrowPairs.forEach(pair => {
        const cellA = document.getElementById(`prob-cell-${pair.from.row}-${pair.from.col}`);
        const cellB = document.getElementById(`prob-cell-${pair.to.row}-${pair.to.col}`);
        if (!cellA || !cellB) return;

        const rA = cellA.getBoundingClientRect();
        const rB = cellB.getBoundingClientRect();

        const x1 = rA.left - tableRect.left + rA.width / 2;
        const y1 = rA.top - tableRect.top + rA.height / 2;
        const x2 = rB.left - tableRect.left + rB.width / 2;
        const y2 = rB.top - tableRect.top + rB.height / 2;

        // Curved arrow (bezier)
        const dx = x2 - x1;
        const dy = y2 - y1;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const bend = Math.min(80, Math.max(30, dist * 0.3));
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const px = -dy / (dist || 1);
        const py = dx / (dist || 1);
        const cx = mx + px * bend;
        const cy = my + py * bend;

        const colorIdx = pair.colorIdx;
        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', pairColors[colorIdx]);
        path.setAttribute('stroke-width', '2');
        path.setAttribute('stroke-opacity', '0.8');
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('marker-end', `url(#prob-arr-${colorIdx})`);
        svg.appendChild(path);
    });

    inner.style.position = 'relative';
    inner.appendChild(svg);
}

// ============ ALL TABLE ============
// Search format: All=123,456,489 (minimum 2 numbers, comma separated)
// Logic:
// 1. Each number (e.g. 123) represents a cell value to find in the fix table
// 2. Find which ROW each number is in (search entire fix table)
// 3. From those rows, extract:
//    - Hundreds digits (first digit of each cell in those rows) → form a 3-digit combo
//    - Tens digits (second digit) → form a 3-digit combo  
//    - Last digits (third digit) → form a 3-digit combo
// 4. Search the fix table for cells containing those digit combos (permutations)
// 5. Display results with yellow highlight on the searched rows

function performAllSearch(numbersStr) {
    const numbers = numbersStr
        .split(',')
        .map(s => s.trim())
        .filter(s => /^\d{3}$/.test(s));

    if (numbers.length === 0) {
        alert('All Table: ဂဏန်းသုံးလုံးတွဲ အနည်းဆုံးတစ်ခု ထည့်ပါ။ (e.g. All=123,456,489)');
        return;
    }

    document.getElementById('table2Section').style.display = 'none';
    document.getElementById('table3Section').style.display = 'none';
    document.getElementById('table4Section').style.display = 'none';
    document.getElementById('table5Section').style.display = 'none';
    document.getElementById('table6Section').style.display = 'block';

    const numRows = tableData.length;
    const numCols = headers.length;
    const totalCells = numRows * numCols;
    const targets = new Set(numbers);
    const permutations = value => new Set(getPermutations3(value));

    // Each window is three consecutive cells in column-major order:
    // row 1-3, row 2-4, ... row 22-24, row 23 -> next column row 1, etc.
    const allFoundCells = [];
    const qualifyingWindows = [];

    for (let startLinear = 0; startLinear <= totalCells - 3; startLinear++) {
        const cells = [0, 1, 2].map(offset => {
            const linear = startLinear + offset;
            const col = Math.floor(linear / numRows);
            const row = linear % numRows;
            return { row, col, value: tableData[row][col] };
        });

        if (cells.some(cell => !/^\d{3}$/.test(cell.value))) continue;

        const digitCombos = {
            hundreds: cells.map(cell => cell.value[0]).join(''),
            tens: cells.map(cell => cell.value[1]).join(''),
            units: cells.map(cell => cell.value[2]).join('')
        };

        const matchedTypes = Object.entries(digitCombos)
            .filter(([, combo]) => [...permutations(combo)].some(value => targets.has(value)))
            .map(([type]) => type);

        // A window is displayed only when at least two of the three digit
        // types match. Two matches are yellow; all three matches are red.
        if (matchedTypes.length < 2) continue;

        const color = matchedTypes.length === 3 ? 'red' : 'yellow';
        qualifyingWindows.push({ cells, matchedTypes, digitCombos, color });
        cells.forEach(cell => {
            allFoundCells.push({
                row: cell.row,
                col: cell.col,
                type: matchedTypes.join(','),
                color,
                combo: digitCombos
            });
        });
    }

    const highlightMap = {};
    qualifyingWindows.forEach(window => {
        window.cells.forEach(({ row, col }) => {
            const key = `${row}-${col}`;
            // Red has priority if a cell belongs to both a two-type and a
            // three-type qualifying window.
            if (window.color === 'red' || !highlightMap[key]) {
                highlightMap[key] = window.color;
            }
        });
    });

    renderAllTable(highlightMap, qualifyingWindows, allFoundCells, numbers);
}

function getPermutations3(str) {
    // Get all unique permutations of a string of digits (length 2-4)
    const perms = new Set();
    const chars = str.split('');
    
    if (chars.length === 2) {
        perms.add(chars[0] + chars[1]);
        perms.add(chars[1] + chars[0]);
        return Array.from(perms);
    }
    
    if (chars.length === 3) {
        for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) {
                if (j === i) continue;
                for (let k = 0; k < 3; k++) {
                    if (k === i || k === j) continue;
                    perms.add(chars[i] + chars[j] + chars[k]);
                }
            }
        }
        return Array.from(perms);
    }
    
    if (chars.length === 4) {
        for (let i = 0; i < 4; i++) {
            for (let j = 0; j < 4; j++) {
                if (j === i) continue;
                for (let k = 0; k < 4; k++) {
                    if (k === i || k === j) continue;
                    // Take 3 at a time from 4 digits
                    perms.add(chars[i] + chars[j] + chars[k]);
                }
            }
        }
        return Array.from(perms);
    }
    
    // For other lengths, just return the string itself
    perms.add(str);
    return Array.from(perms);
}

function renderAllTable(highlightMap, validRows, foundCells, searchNumbers) {
    const inner = document.getElementById('table6Inner');
    inner.innerHTML = '';
    
    const numRows = tableData.length;
    const numCols = headers.length;
    
    // Info header
    const info = document.createElement('div');
    info.style.padding = '10px';
    info.style.color = '#aaa';
    const redWindows = validRows.filter(window => window.color === 'red').length;
    const yellowWindows = validRows.filter(window => window.color === 'yellow').length;
    info.innerHTML = `<strong style="color:#fbbf24">All Table</strong> | Search: ${searchNumbers.join(', ')} | ` +
        `Qualifying 3-row windows: ${validRows.length} | Yellow: ${yellowWindows} | Red: ${redWindows}`;
    inner.appendChild(info);
    
    // Create table
    const table = document.createElement('table');
    table.id = 'allTable';
    table.className = 'data-table';
    
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const rowNumTh = document.createElement('th');
    rowNumTh.textContent = '0';
    rowNumTh.className = 'row-number';
    headerRow.appendChild(rowNumTh);
    
    headers.forEach(h => {
        const th = document.createElement('th');
        th.textContent = h;
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);
    
    const tbody = document.createElement('tbody');
    for (let ri = 0; ri < numRows; ri++) {
        const tr = document.createElement('tr');
        const rowNumTd = document.createElement('td');
        rowNumTd.className = 'row-number';
        rowNumTd.textContent = getRowLabel(ri);
        tr.appendChild(rowNumTd);
        
        for (let ci = 0; ci < numCols; ci++) {
            const td = document.createElement('td');
            td.textContent = tableData[ri][ci];
            td.id = `all-cell-${ri}-${ci}`;
            
            const key = `${ri}-${ci}`;
            if (highlightMap[key] === 'yellow') {
                td.className = 'highlight-yellow';
            } else if (highlightMap[key] === 'red') {
                td.className = 'highlight-red';
            } else if (highlightMap[key] === 'green') {
                td.className = 'highlight-green';
            }
            tr.appendChild(td);
        }
        tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    inner.appendChild(table);
    
    // Results are represented directly by the qualifying three-row windows;
    // the old arrows depended on the removed fixed-row search model.
}
