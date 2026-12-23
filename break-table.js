// Bk"ဘရိတ်" table: mirror the Fixed Table layout and reduce each 3-digit cell
// to the units digit of the sum of its three digits.
function getBkBreakDigit(value) {
    const text = String(value ?? '').trim();
    if (!/^\d{3}$/.test(text)) return text;
    const sum = Number(text[0]) + Number(text[1]) + Number(text[2]);
    return String(sum % 10);
}

// Special pattern search state. The selected cell coordinates define the
// exact shape and gaps; the selected digits are matched as an unordered set.
let bkBreakSelectMode = false;
let bkBreakSelectedCells = [];
let bkBreakSearchMatches = [];
let bkBreakHasSearched = false;
let bkBreakStatusMessage = 'Select ကို ON လုပ်ပြီး Bk Break table မှာ cell ၃ ခုမှ ၄ ခုအထိ ရွေးပါ။';

function bkBreakCellKey(row, col) {
    return row + '-' + col;
}

function updateBkBreakControls() {
    const selectButton = document.getElementById('bkBreakSelectBtn');
    const searchButton = document.getElementById('bkBreakSearchBtn');
    const info = document.getElementById('bkBreakSelectionInfo');
    if (!selectButton || !searchButton || !info) return;

    selectButton.textContent = bkBreakSelectMode ? 'Select: ON' : 'Select: OFF';
    selectButton.classList.toggle('is-active', bkBreakSelectMode);
    selectButton.setAttribute('aria-pressed', bkBreakSelectMode ? 'true' : 'false');
    searchButton.disabled = bkBreakSelectMode;

    const selectedDigits = bkBreakSelectedCells.map(cell => cell.digit).join(' • ');
    const selectionText = 'ရွေးထားသည် ' + bkBreakSelectedCells.length + '/4' +
        (selectedDigits ? ' — ' + selectedDigits : '');
    info.textContent = selectionText + ' | ' + bkBreakStatusMessage;
}

function toggleBkBreakSelectMode() {
    if (!bkBreakSelectMode && bkBreakHasSearched) {
        // Starting a new selection after a completed search starts a fresh pattern.
        bkBreakSelectedCells = [];
        bkBreakSearchMatches = [];
        bkBreakHasSearched = false;
    }

    bkBreakSelectMode = !bkBreakSelectMode;
    bkBreakStatusMessage = bkBreakSelectMode
        ? 'Cell များကို ရွေးပါ။ ရွေးပြီးလျှင် Select ကို OFF လုပ်ပါ။'
        : 'Select ပိတ်ထားသည်။ Search ကိုနှိပ်မှသာ ရှာဖွေပါမည်။';
    renderBkBreakTable();
}

function handleBkBreakCellClick(row, col) {
    if (!bkBreakSelectMode) return;

    const existingIndex = bkBreakSelectedCells.findIndex(cell =>
        cell.row === row && cell.col === col
    );

    if (existingIndex >= 0) {
        bkBreakSelectedCells.splice(existingIndex, 1);
    } else {
        if (bkBreakSelectedCells.length >= 4) {
            bkBreakStatusMessage = 'အများဆုံး cell ၄ ခုသာ ရွေးနိုင်သည်။ ပြန်ဖြုတ်ရန် ရွေးထားသော cell ကို ထပ်နှိပ်ပါ။';
            updateBkBreakControls();
            return;
        }

        bkBreakSelectedCells.push({
            row,
            col,
            digit: getBkBreakDigit(tableData[row][col])
        });
    }

    bkBreakSearchMatches = [];
    bkBreakHasSearched = false;
    bkBreakStatusMessage = bkBreakSelectedCells.length >= 3
        ? 'ရွေးချယ်မှု မှတ်ထားပြီးပါပြီ။ Select ပိတ်ပြီး Search နှိပ်ပါ။'
        : 'အနည်းဆုံး ၃ ခု၊ အများဆုံး ၄ ခု ရွေးပါ။';
    renderBkBreakTable();
}

function clearBkBreakPattern() {
    bkBreakSelectMode = false;
    bkBreakSelectedCells = [];
    bkBreakSearchMatches = [];
    bkBreakHasSearched = false;
    bkBreakStatusMessage = 'ရွေးချယ်မှုနှင့် ရှာဖွေမှုကို ရှင်းပြီးပါပြီ။';
    renderBkBreakTable();
}

function searchBkBreakPattern() {
    if (bkBreakSelectMode) {
        bkBreakStatusMessage = 'အရင် Select ကို OFF လုပ်ပါ။ Select ON ဖြစ်နေစဉ် Search မလုပ်ပါ။';
        updateBkBreakControls();
        return;
    }

    if (bkBreakSelectedCells.length < 3 || bkBreakSelectedCells.length > 4) {
        bkBreakStatusMessage = 'ရှာဖွေရန် cell ၃ ခုမှ ၄ ခုအထိ အရင်ရွေးပါ။';
        updateBkBreakControls();
        return;
    }

    const minRow = Math.min(...bkBreakSelectedCells.map(cell => cell.row));
    const minCol = Math.min(...bkBreakSelectedCells.map(cell => cell.col));
    const offsets = bkBreakSelectedCells.map(cell => ({
        row: cell.row - minRow,
        col: cell.col - minCol
    }));
    const maxRow = Math.max(...offsets.map(cell => cell.row));
    const maxCol = Math.max(...offsets.map(cell => cell.col));
    const targetDigits = bkBreakSelectedCells.map(cell => cell.digit).sort().join('');
    const results = [];

    // Scan every possible placement of the same selected-cell shape. This
    // preserves vertical, horizontal, diagonal, and custom row/column gaps.
    for (let startRow = 0; startRow <= tableData.length - 1 - maxRow; startRow++) {
        for (let startCol = 0; startCol <= headers.length - 1 - maxCol; startCol++) {
            const cells = offsets.map(offset => ({
                row: startRow + offset.row,
                col: startCol + offset.col
            }));
            const digits = cells.map(cell =>
                getBkBreakDigit(tableData[cell.row][cell.col])
            );

            if (digits.some(digit => !/^\d$/.test(digit))) continue;
            if (digits.slice().sort().join('') === targetDigits) {
                results.push({ cells });
            }
        }
    }

    bkBreakSearchMatches = results;
    bkBreakHasSearched = true;
    bkBreakStatusMessage = 'ပုံစံ digit: ' + targetDigits +
        ' | ကိုက်ညီသော pattern: ' + results.length +
        ' ခု | gap နှင့် cell ပုံစံတူညီမှုကို ထိန်းထားပြီး အစဉ်မတူလည်း ရှာထားသည်။';
    renderBkBreakTable();
}

function renderBkBreakTable() {
    const wrapper = document.getElementById('bkBreakWrapper');
    if (!wrapper || typeof tableData === 'undefined' || typeof headers === 'undefined') return;

    const selectedKeys = new Set(bkBreakSelectedCells.map(cell =>
        bkBreakCellKey(cell.row, cell.col)
    ));
    const matchedKeys = new Set();
    bkBreakSearchMatches.forEach(match => {
        match.cells.forEach(cell => matchedKeys.add(bkBreakCellKey(cell.row, cell.col)));
    });

    const inner = document.createElement('div');
    inner.className = 'table-inner';
    const table = document.createElement('table');
    table.id = 'bkBreakTable';

    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const corner = document.createElement('th');
    corner.textContent = '0';
    corner.className = 'row-number';
    headerRow.appendChild(corner);

    headers.forEach((header) => {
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
        rowNumber.textContent = typeof getRowLabel === 'function'
            ? getRowLabel(rowIndex)
            : String(rowIndex + 1);
        tr.appendChild(rowNumber);

        row.forEach((value, colIndex) => {
            const td = document.createElement('td');
            td.textContent = getBkBreakDigit(value);
            const key = bkBreakCellKey(rowIndex, colIndex);

            if (matchedKeys.has(key)) td.classList.add('bk-break-match-cell');
            if (selectedKeys.has(key)) td.classList.add('bk-break-selected-cell');

            if (bkBreakSelectMode) {
                td.classList.add('bk-break-selectable');
                td.title = 'ရွေးရန် / ပြန်ဖြုတ်ရန်';
                td.addEventListener('click', () => handleBkBreakCellClick(rowIndex, colIndex));
            }
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    inner.appendChild(table);
    wrapper.replaceChildren(inner);
    updateBkBreakControls();
}
