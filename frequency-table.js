(function () {
    'use strict';

    const GROUP_COLORS = ['#FFFF00', '#00FF00', '#FF0000'];
    const GROUP_NAMES = ['Yellow', 'Green', 'Red'];
    let groups = [];
    let activeSearch = null;
    let observer = null;

    function getElements() {
        return {
            column: document.getElementById('frequencyColumnSelect'),
            row: document.getElementById('frequencyRowSelect'),
            run: document.getElementById('frequencyFrontButton'),
            clear: document.getElementById('frequencyClearButton'),
            content: document.getElementById('frequencyTableContent'),
            status: document.getElementById('frequencyStartInfo'),
            source: document.getElementById('table1Wrapper')
        };
    }

    function populateSelectors(preserveValues) {
        const el = getElements();
        if (!el.column || !el.row || typeof headers === 'undefined' || typeof tableData === 'undefined') return;
        const oldColumn = preserveValues ? el.column.value : '';
        const oldRow = preserveValues ? el.row.value : '';
        el.column.replaceChildren(new Option('Column ရွေးပါ', ''));
        headers.forEach((header, index) => {
            el.column.add(new Option(String(header), String(index)));
        });
        el.row.replaceChildren(new Option('Row ရွေးပါ', ''));
        for (let i = 1; i <= tableData.length; i++) {
            el.row.add(new Option(String(i), String(i - 1)));
        }
        if (oldColumn !== '' && Number(oldColumn) < headers.length) el.column.value = oldColumn;
        if (oldRow !== '' && Number(oldRow) < tableData.length) el.row.value = oldRow;
    }

    function getPositionForGap(startColumn, startRowOneBased, gap) {
        const columnOffset = Math.floor(gap / startRowOneBased);
        const rowOffset = gap % startRowOneBased;
        const column = startColumn - columnOffset;
        const rowOneBased = startRowOneBased - rowOffset;
        if (column < 0 || rowOneBased < 1 || rowOneBased > tableData.length) return null;
        return { row: rowOneBased - 1, column };
    }

    function getCellValue(position) {
        if (!position || !tableData[position.row]) return '';
        return String(tableData[position.row][position.column] ?? '').trim();
    }

    function findFrontGroups(startColumn, startRow, targetDigit) {
        const found = [];
        for (let gap = 1; ; gap++) {
            const first = getPositionForGap(startColumn, startRow, gap);
            const second = getPositionForGap(startColumn, startRow, gap * 2);
            if (!first || !second) break;
            const positions = [
                { row: startRow - 1, column: startColumn },
                first,
                second
            ];
            const values = positions.map(getCellValue);
            if (values.every(value => /^\d{3}$/.test(value) && value[0] === targetDigit)) {
                found.push({
                    gap,
                    positions,
                    values,
                    color: GROUP_COLORS[found.length % GROUP_COLORS.length],
                    colorName: GROUP_NAMES[found.length % GROUP_NAMES.length]
                });
            }
        }
        return found;
    }

    function renderFrequencyTable() {
        const el = getElements();
        if (!el.content || typeof headers === 'undefined' || typeof tableData === 'undefined') return;
        el.content.replaceChildren();
        const inner = document.createElement('div');
        inner.className = 'table-inner';
        const table = document.createElement('table');
        table.className = 'data-table';
        const thead = document.createElement('thead');
        const headRow = document.createElement('tr');
        const corner = document.createElement('th');
        corner.textContent = '0';
        corner.className = 'row-number';
        headRow.appendChild(corner);
        headers.forEach(header => {
            const th = document.createElement('th');
            th.textContent = String(header);
            headRow.appendChild(th);
        });
        thead.appendChild(headRow);
        table.appendChild(thead);

        const tbody = document.createElement('tbody');
        tableData.forEach((row, rowIndex) => {
            const tr = document.createElement('tr');
            const rowLabel = document.createElement('td');
            rowLabel.className = 'row-number';
            rowLabel.textContent = typeof getRowLabel === 'function' ? getRowLabel(rowIndex) : String(rowIndex + 1);
            tr.appendChild(rowLabel);
            row.forEach((value, columnIndex) => {
                const td = document.createElement('td');
                td.textContent = String(value ?? '');
                td.id = 'frequency-cell-' + rowIndex + '-' + columnIndex;
                tr.appendChild(td);
            });
            tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        inner.appendChild(table);
        el.content.appendChild(inner);

        if (groups.length) {
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('class', 'frequency-lines');
            const width = Math.max(inner.scrollWidth, table.scrollWidth);
            const height = Math.max(inner.scrollHeight, table.scrollHeight);
            svg.setAttribute('width', String(width));
            svg.setAttribute('height', String(height));
            svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
            const innerRect = inner.getBoundingClientRect();

            groups.forEach(group => {
                const centers = group.positions.map(position => {
                    const cell = document.getElementById('frequency-cell-' + position.row + '-' + position.column);
                    if (!cell) return null;
                    const rect = cell.getBoundingClientRect();
                    return { x: rect.left - innerRect.left + rect.width / 2, y: rect.top - innerRect.top + rect.height / 2, cell };
                });
                if (centers.some(point => !point)) return;
                centers.forEach(point => {
                    point.cell.classList.add('frequency-group-cell');
                    if (!point.cell.dataset.frequencyColored) {
                        point.cell.style.backgroundColor = group.color;
                        point.cell.style.outlineColor = group.color;
                        point.cell.dataset.frequencyColored = 'true';
                    }
                });
                for (let i = 0; i < centers.length - 1; i++) {
                    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                    line.setAttribute('x1', String(centers[i].x));
                    line.setAttribute('y1', String(centers[i].y));
                    line.setAttribute('x2', String(centers[i + 1].x));
                    line.setAttribute('y2', String(centers[i + 1].y));
                    line.setAttribute('stroke', group.color);
                    line.setAttribute('stroke-width', '3');
                    line.setAttribute('stroke-linecap', 'round');
                    svg.appendChild(line);
                }
            });
            inner.appendChild(svg);
        }

        const note = document.createElement('div');
        note.className = 'frequency-result-note';
        if (groups.length) {
            note.textContent = 'တွေ့ရှိသော Group ' + groups.length + ' ခု — ' +
                groups.map(group => 'Gap ' + group.gap + ' (' + group.colorName + ')').join('၊ ');
        } else {
            note.textContent = 'ရှာဖွေရလဒ် မရှိသေးပါ။ Columns နဲ့ Row ကိုရွေးပြီး ရှေ့ ကိုနှိပ်ပါ။';
        }
        el.content.appendChild(note);
    }

    function runFrontSearch() {
        const el = getElements();
        if (!el.column || !el.row || el.column.value === '' || el.row.value === '') {
            el.status.textContent = 'စမှတ်အတွက် Columns နဲ့ Row နှစ်ခုလုံးကို ရွေးချယ်ပါ။';
            return;
        }
        const startColumn = Number(el.column.value);
        const startRowIndex = Number(el.row.value);
        const startValue = String(tableData[startRowIndex]?.[startColumn] ?? '').trim();
        if (!/^\d{3}$/.test(startValue)) {
            el.status.textContent = 'ရွေးထားသော စမှတ် Cell တွင် ဂဏန်း ၃ လုံး မရှိပါ။';
            groups = [];
            renderFrequencyTable();
            return;
        }
        const targetDigit = startValue[0];
        activeSearch = { startColumn, startRowIndex };
        groups = findFrontGroups(startColumn, startRowIndex + 1, targetDigit);
        el.status.textContent = 'စမှတ်: Column ' + headers[startColumn] + ', Row ' + (startRowIndex + 1) +
            ' (' + startValue + ') | ရှေ့ဂဏန်း ' + targetDigit +
            ' | Group ' + groups.length + ' ခု တွေ့ရှိသည်။ Gap တစ်ခုစီကို မူလစမှတ်မှ ပြန်တွက်ထားသည်။';
        renderFrequencyTable();
    }

    function clearResults() {
        groups = [];
        activeSearch = null;
        const el = getElements();
        if (el.status) el.status.textContent = 'ရလဒ်ရှင်းလင်းပြီးပါပြီ။ Columns နဲ့ Row ကိုရွေးပြီး ရှေ့ ကိုနှိပ်ပါ။';
        renderFrequencyTable();
    }

    function setup() {
        const el = getElements();
        if (!el.column || el.column.dataset.ready === 'true') return;
        el.column.dataset.ready = 'true';
        populateSelectors(false);
        el.run.addEventListener('click', runFrontSearch);
        el.clear.addEventListener('click', clearResults);
        el.column.addEventListener('change', clearResults);
        el.row.addEventListener('change', clearResults);
        renderFrequencyTable();

        if (el.source && typeof MutationObserver !== 'undefined') {
            observer = new MutationObserver(() => {
                const previousColumn = el.column.value;
                const previousRow = el.row.value;
                populateSelectors(true);
                if (previousColumn !== el.column.value || previousRow !== el.row.value) {
                    groups = [];
                    activeSearch = null;
                }
                if (activeSearch) runFrontSearch();
                else renderFrequencyTable();
            });
            observer.observe(el.source, { childList: true, subtree: true, characterData: true });
        }
    }

    document.addEventListener('DOMContentLoaded', setup);
})();