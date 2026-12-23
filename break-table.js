// Bk"ဘရိတ်" table: mirror the Fixed Table layout and reduce each 3-digit cell
// to the units digit of the sum of its three digits.
function getBkBreakDigit(value) {
    const text = String(value ?? '').trim();
    if (!/^\d{3}$/.test(text)) return text;
    const sum = Number(text[0]) + Number(text[1]) + Number(text[2]);
    return String(sum % 10);
}

// Special search: capture 3-4 cells, then search the same relative shape.
// Digit order is flexible, so 525 also matches 552 and 255.
let bkBreakSelectMode = false;
let bkBreakSelections = [];
let bkBreakMatches = [];

function setupBkBreakSearchControls() {
    const selectButton = document.getElementById('bkBreakSelectBtn');
    const searchButton = document.getElementById('bkBreakSearchBtn');
    const clearButton = document.getElementById('bkBreakClearBtn');
    if (!selectButton || !searchButton || !clearButton || selectButton.dataset.ready === 'true') return;

    selectButton.dataset.ready = 'true';
    selectButton.addEventListener('click', () => {
        bkBreakSelectMode = !bkBreakSelectMode;
        selectButton.textContent = bkBreakSelectMode ? 'Select: ON' : 'Select: OFF';
        selectButton.classList.toggle('active', bkBreakSelectMode);
        selectButton.setAttribute('aria-pressed', bkBreakSelectMode ? 'true' : 'false');
        const breakTable = document.getElementById('bkBreakTable');
        if (breakTable) breakTable.classList.toggle('bk-break-selecting', bkBreakSelectMode);
        if (bkBreakSelectMode) {
            bkBreakMatches = [];
            document.querySelectorAll('#bkBreakTable .bk-break-match').forEach(cell => cell.classList.remove('bk-break-match'));
            setBkBreakStatus('Select ဖွင့်ထားသည်။ ဘရိတ် Table ထဲမှ cell ၃ ခု သို့မဟုတ် ၄ ခုအထိ ရွေးပါ။');
        } else {
            setBkBreakStatus('Select ပိတ်ထားသည်။ ရွေးထားသောပုံစံကို သိမ်းထားသည်။ Search ကိုနှိပ်မှသာ ရှာဖွေမည်။');
        }
    });

    searchButton.addEventListener('click', performBkBreakSpecialSearch);
    clearButton.addEventListener('click', () => {
        bkBreakSelectMode = false;
        bkBreakSelections = [];
        bkBreakMatches = [];
        selectButton.textContent = 'Select: OFF';
        selectButton.classList.remove('active');
        selectButton.setAttribute('aria-pressed', 'false');
        renderBkBreakTable();
        setBkBreakStatus('ရွေးချယ်ထားသော ပုံစံကို ဖျက်ပြီးပါပြီ။ Select ကိုနှိပ်၍ အသစ်ရွေးနိုင်သည်။');
    });
    setBkBreakStatus('Select ကိုနှိပ်ပြီး ဘရိတ် Table မှ cell ၃ ခု သို့မဟုတ် ၄ ခု ရွေးပါ။');
}

function setBkBreakStatus(message) {
    const status = document.getElementById('bkBreakSearchStatus');
    if (status) status.textContent = message;
}

function addBkBreakSelection(rowIndex, columnIndex, value, cell) {
    if (!bkBreakSelectMode) return;
    if (bkBreakSelections.some(item => item.rowIndex === rowIndex && item.columnIndex === columnIndex)) {
        setBkBreakStatus('ဒီ cell ကို ရွေးပြီးသားဖြစ်သည်။ အခြား cell ကို ရွေးပါ။');
        return;
    }
    if (bkBreakSelections.length >= 4) {
        setBkBreakStatus('အများဆုံး cell ၄ ခုသာ ရွေးနိုင်သည်။ Select ကိုပိတ်ပြီး Search ကိုနှိပ်ပါ။');
        return;
    }

    const selection = {
        rowIndex,
        columnIndex,
        value: String(value)
    };
    bkBreakSelections.push(selection);
    cell.classList.add('bk-break-selected');
    cell.title = 'ရွေးထားသော နံပါတ် ' + bkBreakSelections.length;
    setBkBreakStatus(
        'ရွေးထားသည် ' + bkBreakSelections.length + '/4 — ' +
        bkBreakSelections.map(item => item.value).join(' - ') +
        (bkBreakSelections.length < 3 ? '။ အနည်းဆုံး ၃ ခု ရွေးပါ။' : '။ ထပ်ရွေးနိုင်သည်၊ သို့မဟုတ် Select ပိတ်ပြီး Search နှိပ်ပါ။')
    );
}

function performBkBreakSpecialSearch() {
    if (bkBreakSelectMode) {
        setBkBreakStatus('ရှာဖွေမှု မစတင်သေးပါ။ Select ကိုအရင်ပိတ်ပြီးမှ Search ကိုနှိပ်ပါ။');
        return;
    }
    if (bkBreakSelections.length < 3) {
        setBkBreakStatus('Search လုပ်ရန် cell အနည်းဆုံး ၃ ခု ရွေးထားရမည်။');
        return;
    }

    const minRow = Math.min(...bkBreakSelections.map(item => item.rowIndex));
    const minColumn = Math.min(...bkBreakSelections.map(item => item.columnIndex));
    const pattern = bkBreakSelections.map(item => ({
        rowOffset: item.rowIndex - minRow,
        columnOffset: item.columnIndex - minColumn
    }));
    const maxRowOffset = Math.max(...pattern.map(item => item.rowOffset));
    const maxColumnOffset = Math.max(...pattern.map(item => item.columnOffset));
    const wantedDigits = bkBreakSelections.map(item => item.value).sort().join('');
    const found = [];

    for (let top = 0; top <= tableData.length - 1 - maxRowOffset; top++) {
        for (let left = 0; left <= headers.length - 1 - maxColumnOffset; left++) {
            const positions = pattern.map(point => ({
                rowIndex: top + point.rowOffset,
                columnIndex: left + point.columnOffset
            }));
            const values = positions.map(point => {
                const row = tableData[point.rowIndex];
                return row && row[point.columnIndex] !== undefined
                    ? getBkBreakDigit(row[point.columnIndex])
                    : null;
            });
            if (values.some(value => value === null)) continue;
            if (values.slice().sort().join('') === wantedDigits) {
                found.push(positions);
            }
        }
    }

    bkBreakMatches = found;
    renderBkBreakTable();

    const shapeDescription = pattern.map(point => '(' + point.rowOffset + ',' + point.columnOffset + ')').join(' ');
    setBkBreakStatus(
        'ရွေးထားသော ဂဏန်း: ' + bkBreakSelections.map(item => item.value).join(' - ') +
        ' | ပုံစံအကွာအဝေး: ' + shapeDescription +
        ' | တွေ့ရှိမှု: ' + found.length + ' ခု။ Digit အစီအစဉ်ပြောင်းထားသည့် ပုံစံများပါဝင်သည်။'
    );

    // List every match with its row/column positions as well as highlighting it.
    const resultsPanel = document.getElementById('bkBreakSearchResults');
    if (resultsPanel) {
        resultsPanel.replaceChildren();
        if (!found.length) {
            resultsPanel.textContent = 'ကိုက်ညီသော ပုံစံ မတွေ့ပါ။';
        } else {
            const heading = document.createElement('strong');
            heading.textContent = 'တွေ့ရှိသော ပုံစံများ (' + found.length + ' ခု)';
            resultsPanel.appendChild(heading);
            const list = document.createElement('ol');
            found.forEach((positions) => {
                const item = document.createElement('li');
                const digits = positions.map(point => getBkBreakDigit(tableData[point.rowIndex][point.columnIndex])).join('');
                const locations = positions.map(point =>
                    'Row ' + getRowLabel(point.rowIndex) + ' / Column ' + headers[point.columnIndex]
                ).join(' → ');
                item.textContent = digits + ' — ' + locations;
                list.appendChild(item);
            });
            resultsPanel.appendChild(list);
        }
    }
}

function renderBkBreakTable() {
    const wrapper = document.getElementById('bkBreakWrapper');
    if (!wrapper || typeof tableData === 'undefined' || typeof headers === 'undefined') return;

    const selectedKeys = new Set(bkBreakSelections.map(item => item.rowIndex + ':' + item.columnIndex));
    const matchedKeys = new Set();
    bkBreakMatches.forEach(match => match.forEach(point => matchedKeys.add(point.rowIndex + ':' + point.columnIndex)));

    const inner = document.createElement('div');
    inner.className = 'table-inner';
    const table = document.createElement('table');
    table.id = 'bkBreakTable';
    if (bkBreakSelectMode) table.classList.add('bk-break-selecting');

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

        row.forEach((value, columnIndex) => {
            const digit = getBkBreakDigit(value);
            const td = document.createElement('td');
            td.className = 'bk-break-cell';
            td.textContent = digit;
            td.dataset.rowIndex = String(rowIndex);
            td.dataset.columnIndex = String(columnIndex);
            const key = rowIndex + ':' + columnIndex;
            if (selectedKeys.has(key)) td.classList.add('bk-break-selected');
            if (matchedKeys.has(key)) td.classList.add('bk-break-match');
            td.addEventListener('click', () => addBkBreakSelection(rowIndex, columnIndex, digit, td));
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    inner.appendChild(table);
    wrapper.replaceChildren(inner);
}

document.addEventListener('DOMContentLoaded', setupBkBreakSearchControls);
