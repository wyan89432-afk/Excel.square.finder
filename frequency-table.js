(function () {
    'use strict';

    const GROUP_COLORS = ['#FFFF00', '#00FF00', '#FF0000'];
    const GROUP_NAMES = ['Yellow', 'Green', 'Red'];
    let groups = [];
    let activeSearch = null;

    function getElements() {
        return {
            column: document.getElementById('frequencyColumnSelect'),
            row: document.getElementById('frequencyRowSelect'),
            frontRun: document.getElementById('frequencyFrontButton'),
            backRun: document.getElementById('frequencyBackButton'),
            middleRun: document.getElementById('frequencyMiddleButton'),
            guRun: document.getElementById('frequencyGuButton'),
            frontSumRun: document.getElementById('frequencyFrontSumButton'),
            mixToggle: document.getElementById('frequencyMixToggle'),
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

    // Gap 1 onwards follows the same row-back / previous-column sequence
    // already used by the front-digit search.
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

    // A group begins at the selected cell and checks equal-gap positions.
    // Three matching cells are required; a fourth matching cell is included
    // when present. Every gap is calculated again from the original start.
    function findDigitGroups(startColumn, startRow, targetDigit, digitIndex, maxGroupSize) {
        const found = [];
        const startPosition = { row: startRow - 1, column: startColumn };

        for (let gap = 1; ; gap++) {
            const first = getPositionForGap(startColumn, startRow, gap);
            const second = getPositionForGap(startColumn, startRow, gap * 2);
            if (!first || !second) break;

            const basePositions = [startPosition, first, second];
            const baseValues = basePositions.map(getCellValue);
            const baseMatches = baseValues.every(value =>
                /^\d{3}$/.test(value) && value[digitIndex] === targetDigit
            );
            if (!baseMatches) continue;

            const positions = basePositions.slice();
            const fourth = maxGroupSize >= 4 ? getPositionForGap(startColumn, startRow, gap * 3) : null;
            if (fourth) {
                const fourthValue = getCellValue(fourth);
                if (/^\d{3}$/.test(fourthValue) && fourthValue[digitIndex] === targetDigit) {
                    positions.push(fourth);
                }
            }

            found.push({
                gap,
                positions,
                values: positions.map(getCellValue),
                color: GROUP_COLORS[found.length % GROUP_COLORS.length],
                colorName: GROUP_NAMES[found.length % GROUP_NAMES.length]
            });
        }
        return found;
    }

    // Gu always follows the same gap positions as the front search.
    // Mix OFF: compare only the selected start's hundred/unit pair in either
    // order; the tens digit is deliberately ignored. Mix ON: compare sums.
    function findGuGroups(startColumn, startRow, startValue, mixEnabled) {
        const startHundred = Number(startValue[0]);
        const startUnit = Number(startValue[2]);
        const targetSum = startHundred + startUnit;

        const matches = value => {
            if (!/^\d{3}$/.test(value)) return false;
            const hundred = Number(value[0]);
            const unit = Number(value[2]);

            if (mixEnabled) {
                return hundred + unit === targetSum;
            }

            // Exact unordered pair: e.g. 23 accepts 203, 213, 223...
            // and 32 accepts 302, 312, 322... regardless of tens digit.
            return (hundred === startHundred && unit === startUnit) ||
                (hundred === startUnit && unit === startHundred);
        };

        const found = [];
        const startPosition = { row: startRow - 1, column: startColumn };

        // Check every valid gap from the original selected cell. A failed
        // match at one gap must not prevent checking the next gap.
        for (let gap = 1; ; gap++) {
            const first = getPositionForGap(startColumn, startRow, gap);
            const second = getPositionForGap(startColumn, startRow, gap * 2);
            if (!first || !second) break;

            const basePositions = [startPosition, first, second];
            if (!basePositions.every(position => matches(getCellValue(position)))) continue;

            const positions = basePositions.slice();
            const fourth = getPositionForGap(startColumn, startRow, gap * 3);
            if (fourth && matches(getCellValue(fourth))) positions.push(fourth);

            const colorIndex = found.length % GROUP_COLORS.length;
            found.push({
                gap,
                positions,
                values: positions.map(getCellValue),
                color: GROUP_COLORS[colorIndex],
                colorName: GROUP_NAMES[colorIndex]
            });
        }
        return found;
    }

    // Front-sum scans forward through columns: finish the selected column
    // from the selected row upward, then continue at the same row in the next
    // column, stopping at the final available column (e.g. column 69).
    function getFrontSumPositionForGap(startColumn, startRowOneBased, gap) {
        const columnOffset = Math.floor(gap / startRowOneBased);
        const rowOffset = gap % startRowOneBased;
        const column = startColumn + columnOffset;
        const rowOneBased = startRowOneBased - rowOffset;

        if (column < 0 || column >= headers.length ||
            rowOneBased < 1 || rowOneBased > tableData.length) return null;

        return { row: rowOneBased - 1, column };
    }

    // Front-sum compares the hundred/ten pair, ignoring the unit digit.
    // Mix OFF accepts the exact pair in either order; Mix ON accepts any
    // hundred/ten pair whose sum equals the selected pair's sum.
    function findFrontSumGroups(startColumn, startRow, startValue, mixEnabled) {
        const startPair = startValue.slice(0, 2);
        const reversePair = startPair[1] + startPair[0];
        const targetSum = Number(startPair[0]) + Number(startPair[1]);

        const matches = value => {
            if (!/^\\d{3}$/.test(value)) return false;

            // Mix OFF: only the selected first-two-digit pair or its reverse.
            // Example: start 234 accepts 23x and 32x, regardless of the last digit.
            if (!mixEnabled) {
                const candidatePair = value.slice(0, 2);
                return candidatePair === startPair || candidatePair === reversePair;
            }

            // Mix ON: any first-two-digit pair with the same digit sum.
            return Number(value[0]) + Number(value[1]) === targetSum;
        };
        const found = [];
        const startPosition = { row: startRow - 1, column: startColumn };

        for (let gap = 1; ; gap++) {
            const first = getFrontSumPositionForGap(startColumn, startRow, gap);
            const second = getFrontSumPositionForGap(startColumn, startRow, gap * 2);
            if (!first || !second) break;

            const basePositions = [startPosition, first, second];
            if (!basePositions.every(position => matches(getCellValue(position)))) continue;

            const positions = basePositions.slice();
            const fourth = getFrontSumPositionForGap(startColumn, startRow, gap * 3);
            if (fourth && matches(getCellValue(fourth))) positions.push(fourth);

            const colorIndex = found.length % GROUP_COLORS.length;
            found.push({
                gap,
                positions,
                values: positions.map(getCellValue),
                color: GROUP_COLORS[colorIndex],
                colorName: GROUP_NAMES[colorIndex]
            });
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
                    return {
                        x: rect.left - innerRect.left + rect.width / 2,
                        y: rect.top - innerRect.top + rect.height / 2,
                        cell
                    };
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
                groups.map(group => 'Gap ' + group.gap + ' / Cell ' + group.positions.length + ' ခု (' + group.colorName + ')').join('၊ ');
        } else {
            note.textContent = 'ရှာဖွေရလဒ် မရှိသေးပါ။ Columns နဲ့ Row ကိုရွေးပြီး ရှေ့၊ နောက်၊ လယ် သို့မဟုတ် ဂွ ကိုနှိပ်ပါ။';
        }
        el.content.appendChild(note);
    }

    // Dedicated Gu search path, isolated from front/back/middle modes.
    function runGuSearch() {
        const el = getElements();
        if (!el.column || !el.row || el.column.value === '' || el.row.value === '') {
            if (el.status) el.status.textContent = 'ဂွရှာရန် Columns နဲ့ Row နှစ်ခုလုံးကို ရွေးချယ်ပါ။';
            return;
        }

        const startColumn = Number(el.column.value);
        const startRowIndex = Number(el.row.value);
        const startValue = String(tableData[startRowIndex]?.[startColumn] ?? '').trim();
        if (!/^\d{3}$/.test(startValue)) {
            activeSearch = null;
            groups = [];
            if (el.status) el.status.textContent = 'ရွေးထားသော စမှတ် Cell တွင် ဂဏန်း ၃ လုံး မရှိပါ။';
            renderFrequencyTable();
            return;
        }

        const mixEnabled = Boolean(el.mixToggle && el.mixToggle.checked);
        const hundred = Number(startValue[0]);
        const unit = Number(startValue[2]);
        const targetSum = hundred + unit;
        activeSearch = { startColumn, startRowIndex, mode: 'gu' };
        groups = findGuGroups(startColumn, startRowIndex + 1, startValue, mixEnabled);

        if (el.status) {
            el.status.textContent = 'စမှတ်: Column ' + headers[startColumn] +
                ', Row ' + (startRowIndex + 1) + ' (' + startValue + ') | ' +
                'ဂွအတွဲ (' + hundred + unit + ' / ' + unit + hundred + ')' +
                (mixEnabled ? ' | ရောရာ: ပေါင်းလဒ် ' + targetSum : '') +
                ' | Group ' + groups.length + ' ခု တွေ့ရှိသည်။ Group တစ်ခုလျှင် Cell ၃ ခုမှ ၄ ခုအထိ ပါဝင်ပြီး Gap တစ်ခုစီကို မူလစမှတ်မှ ပြန်တွက်ထားသည်။';
        }

        if (el.frontRun) el.frontRun.classList.remove('is-active');
        if (el.backRun) el.backRun.classList.remove('is-active');
        if (el.middleRun) el.middleRun.classList.remove('is-active');
        if (el.guRun) el.guRun.classList.add('is-active');
        if (el.frontSumRun) el.frontSumRun.classList.remove('is-active');
        renderFrequencyTable();
    }

    // Dedicated front-sum mode; kept separate from front/back/middle/Gu.
    function runFrontSumSearch() {
        const el = getElements();
        if (!el.column || !el.row || el.column.value === '' || el.row.value === '') {
            if (el.status) el.status.textContent = 'ရှေ့ပေါင်းရှာရန် Columns နဲ့ Row နှစ်ခုလုံးကို ရွေးချယ်ပါ။';
            return;
        }

        const startColumn = Number(el.column.value);
        const startRowIndex = Number(el.row.value);
        const startValue = String(tableData[startRowIndex]?.[startColumn] ?? '').trim();
        if (!/^\d{3}$/.test(startValue)) {
            activeSearch = null;
            groups = [];
            if (el.status) el.status.textContent = 'ရွေးထားသော စမှတ် Cell တွင် ဂဏန်း ၃ လုံး မရှိပါ။';
            renderFrequencyTable();
            return;
        }

        const mixEnabled = Boolean(el.mixToggle && el.mixToggle.checked);
        const hundred = Number(startValue[0]);
        const ten = Number(startValue[1]);
        const targetSum = hundred + ten;
        activeSearch = { startColumn, startRowIndex, mode: 'front-sum' };
        groups = findFrontSumGroups(startColumn, startRowIndex + 1, startValue, mixEnabled);

        if (el.status) {
            el.status.textContent = 'စမှတ်: Column ' + headers[startColumn] +
                ', Row ' + (startRowIndex + 1) + ' (' + startValue + ') | ' +
                'ရှေ့ပေါင်းအတွဲ (' + hundred + ten + ' / ' + ten + hundred + ')' +
                (mixEnabled ? ' | ရောရာ: ပေါင်းလဒ် ' + targetSum : '') +
                ' | Group ' + groups.length + ' ခု တွေ့ရှိသည်။ Group တစ်ခုလျှင် Cell ၃ ခုမှ ၄ ခုအထိ ပါဝင်သည်။';
        }

        if (el.frontRun) el.frontRun.classList.remove('is-active');
        if (el.backRun) el.backRun.classList.remove('is-active');
        if (el.middleRun) el.middleRun.classList.remove('is-active');
        if (el.guRun) el.guRun.classList.remove('is-active');
        if (el.guRun) el.guRun.classList.remove('is-active');
        if (el.frontSumRun) el.frontSumRun.classList.add('is-active');
        renderFrequencyTable();
    }

    function runSearch(mode) {
        if (mode === 'gu') { runGuSearch(); return; }
        if (mode === 'front-sum') { runFrontSumSearch(); return; }
        const el = getElements();
        if (!el.column || !el.row || el.column.value === '' || el.row.value === '') {
            if (el.status) el.status.textContent = 'စမှတ်အတွက် Columns နဲ့ Row နှစ်ခုလုံးကို ရွေးချယ်ပါ။';
            return;
        }

        const startColumn = Number(el.column.value);
        const startRowIndex = Number(el.row.value);
        const startValue = String(tableData[startRowIndex]?.[startColumn] ?? '').trim();
        if (!/^\d{3}$/.test(startValue)) {
            activeSearch = null;
            groups = [];
            if (el.status) el.status.textContent = 'ရွေးထားသော စမှတ် Cell တွင် ဂဏန်း ၃ လုံး မရှိပါ။';
            renderFrequencyTable();
            return;
        }

        activeSearch = { startColumn, startRowIndex, mode };
        const mixEnabled = Boolean(el.mixToggle && el.mixToggle.checked);
        let digitLabel;
        const digitIndex = mode === 'front' ? 0 : mode === 'middle' ? 1 : 2;
        const targetDigit = startValue[digitIndex];
        const maxGroupSize = mode === 'front' ? 3 : 4;
        groups = findDigitGroups(startColumn, startRowIndex + 1, targetDigit, digitIndex, maxGroupSize);
        digitLabel = mode === 'front' ? 'ရှေ့ဂဏန်း (Hundreds digit)' :
            mode === 'middle' ? 'လယ်ဂဏန်း (Tens digit)' : 'နောက်ဆုံးဂဏန်း (Unit digit)';
        if (el.status) {
            const modeDetail = mode === 'gu' ? digitLabel : digitLabel + ' ' + targetDigit;
            el.status.textContent = 'စမှတ်: Column ' + headers[startColumn] + ', Row ' + (startRowIndex + 1) +
                ' (' + startValue + ') | ' + modeDetail +
                ' | Group ' + groups.length + ' ခု တွေ့ရှိသည်။ Group တစ်ခုလျှင် Cell ' + (mode === 'front' ? '၃ ခု' : '၃ ခုမှ ၄ ခုအထိ') + ' ပါဝင်ပြီး Gap တစ်ခုစီကို မူလစမှတ်မှ ပြန်တွက်ထားသည်။';
        }

        if (el.frontRun) el.frontRun.classList.toggle('is-active', mode === 'front');
        if (el.backRun) el.backRun.classList.toggle('is-active', mode === 'back');
        if (el.middleRun) el.middleRun.classList.toggle('is-active', mode === 'middle');
        if (el.guRun) el.guRun.classList.toggle('is-active', mode === 'gu');
        if (el.frontSumRun) el.frontSumRun.classList.remove('is-active');
        renderFrequencyTable();
    }

    function clearResults() {
        groups = [];
        activeSearch = null;
        const el = getElements();
        if (el.status) el.status.textContent = 'ရလဒ်ရှင်းလင်းပြီးပါပြီ။ Columns နဲ့ Row ကိုရွေးပြီး ရှေ့ သို့မဟုတ် နောက် ကိုနှိပ်ပါ။';
        renderFrequencyTable();
    }

    function setup() {
        const el = getElements();
        if (!el.column || el.column.dataset.ready === 'true') return;
        el.column.dataset.ready = 'true';
        populateSelectors(false);

        el.frontRun.addEventListener('click', () => runSearch('front'));
        el.backRun.addEventListener('click', () => runSearch('back'));
        if (el.middleRun) el.middleRun.addEventListener('click', () => runSearch('middle'));
        if (el.guRun) el.guRun.addEventListener('click', runGuSearch);
        if (el.frontSumRun) el.frontSumRun.addEventListener('click', runFrontSumSearch);
        if (el.mixToggle) el.mixToggle.addEventListener('change', () => {
            if (activeSearch && activeSearch.mode === 'gu') runGuSearch();
            else if (activeSearch && activeSearch.mode === 'front-sum') runFrontSumSearch();
        });
        el.clear.addEventListener('click', clearResults);
        el.column.addEventListener('change', clearResults);
        el.row.addEventListener('change', clearResults);
        renderFrequencyTable();

        if (el.source && typeof MutationObserver !== 'undefined') {
            const observer = new MutationObserver(() => {
                const previousColumn = el.column.value;
                const previousRow = el.row.value;
                populateSelectors(true);
                if (previousColumn !== el.column.value || previousRow !== el.row.value) {
                    groups = [];
                    activeSearch = null;
                }
                if (activeSearch) runSearch(activeSearch.mode);
                else renderFrequencyTable();
            });
            observer.observe(el.source, { childList: true, subtree: true, characterData: true });
        }
    }

    document.addEventListener('DOMContentLoaded', setup);
})();