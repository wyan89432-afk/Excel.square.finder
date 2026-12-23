// Bk"ဘရိတ်" table: mirror the Fixed Table layout and reduce each 3-digit cell
// to the units digit of the sum of its three digits.
function getBkBreakDigit(value) {
    const text = String(value ?? '').trim();
    if (!/^\d{3}$/.test(text)) return text;
    const sum = Number(text[0]) + Number(text[1]) + Number(text[2]);
    return String(sum % 10);
}

function renderBkBreakTable() {
    const wrapper = document.getElementById('bkBreakWrapper');
    if (!wrapper || typeof tableData === 'undefined' || typeof headers === 'undefined') return;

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

        row.forEach((value) => {
            const td = document.createElement('td');
            td.textContent = getBkBreakDigit(value);
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    inner.appendChild(table);
    wrapper.replaceChildren(inner);
}
