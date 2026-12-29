(function () {
    'use strict';

    const GROUP_COLORS = ['#FFFF00', '#00FF00', '#FF0000'];
    const GROUP_NAMES = ['Yellow', 'Green', 'Red'];
    let groups = [];
    let activeSearch = null;
    let estimateReport = null;
    let selectedEstimateGroupIndex = null;

    function getElements() {
        return {
            column: document.getElementById('frequencyColumnSelect'),
            row: document.getElementById('frequencyRowSelect'),
            frontRun: document.getElementById('frequencyFrontButton'),
            backRun: document.getElementById('frequencyBackButton'),
            middleRun: document.getElementById('frequencyMiddleButton'),
            guRun: document.getElementById('frequencyGuButton'),
            frontSumRun: document.getElementById('frequencyFrontSumButton'),
            backSumRun: document.getElementById('frequencyBackSumButton'),
            sameRun: document.getElementById('frequencySameButton'),
            mixToggle: document.getElementById('frequencyMixToggle'),
            estimateToggle: document.getElementById('frequencyEstimateToggle'),
            clear: document.getElementById('frequencyClearButton'),
            content: document.getElementById('frequencyTableContent'),
            downloadButton: document.getElementById('frequencyDownloadButton'),
            downloadStatus: document.getElementById('frequencyDownloadStatus'),
            status: document.getElementById('frequencyStartInfo'),
            report: document.getElementById('frequencyEstimateReport'),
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

    // Traverse column-major from the selected cell:
    // move upward to Row 1, then continue at Row 24 of the previous column.
    // Stop only after reaching the first column (Column 69), Row 1.
    function getPositionForGap(startColumn, startRowOneBased, gap) {
        const rowCount = tableData.length;
        if (!rowCount || gap < 0) return null;
        const startLinear = startColumn * rowCount + (startRowOneBased - 1);
        const targetLinear = startLinear - gap;
        if (targetLinear < 0) return null;
        return {
            row: targetLinear % rowCount,
            column: Math.floor(targetLinear / rowCount)
        };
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

    // Front-sum compares the hundred/ten pair, ignoring the unit digit.
    // Mix OFF accepts the exact pair in either order; Mix ON accepts any
    // hundred/ten pair whose sum equals the selected pair's sum.
    function findFrontSumGroups(startColumn, startRow, startValue, mixEnabled) {
        // Match the proven Gu grouping/traversal pattern exactly.
        // Front-sum uses Hundred + Ten; Unit is deliberately ignored.
        const startHundred = Number(startValue[0]);
        const startTen = Number(startValue[1]);
        const targetSum = startHundred + startTen;

        const matches = value => {
            if (!/^\d{3}$/.test(value)) return false;
            const hundred = Number(value[0]);
            const ten = Number(value[1]);

            if (mixEnabled) {
                return hundred + ten === targetSum;
            }

            // Mix OFF: exact unordered Hundred/Ten pair.
            return (hundred === startHundred && ten === startTen) ||
                (hundred === startTen && ten === startHundred);
        };

        const found = [];
        const startPosition = { row: startRow - 1, column: startColumn };

        // Same gap sequence as Gu: every gap is measured from the
        // original selected cell, checking 1x, 2x, and optionally 3x.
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

    // နောက်ပေါင်း = Tens + Unit; Hundreds digit is ignored.
    // ရောရာ ON compares only the last digit of the sum (modulo 10).
    function findBackSumGroups(startColumn, startRow, startValue, mixEnabled) {
        const startTen = Number(startValue[1]);
        const startUnit = Number(startValue[2]);
        const targetLastDigit = (startTen + startUnit) % 10;
        const matches = value => {
            if (!/^\d{3}$/.test(value)) return false;
            const ten = Number(value[1]);
            const unit = Number(value[2]);
            if (mixEnabled) return (ten + unit) % 10 === targetLastDigit;
            return (ten === startTen && unit === startUnit) ||
                (ten === startUnit && unit === startTen);
        };

        const found = [];
        const startPosition = { row: startRow - 1, column: startColumn };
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
                gap, positions, values: positions.map(getCellValue),
                color: GROUP_COLORS[colorIndex], colorName: GROUP_NAMES[colorIndex]
            });
        }
        return found;
    }

    function runBackSumSearch() {
        const el = getElements();
        if (el.estimateToggle && el.estimateToggle.checked) { runEstimateSearch('back-sum'); return; }
        if (!el.column || !el.row || el.column.value === '' || el.row.value === '') {
            if (el.status) el.status.textContent = 'နောက်ပေါင်းရှာရန် Columns နဲ့ Row နှစ်ခုလုံးကို ရွေးချယ်ပါ။';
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
        const ten = Number(startValue[1]);
        const unit = Number(startValue[2]);
        const targetLastDigit = (ten + unit) % 10;
        activeSearch = { startColumn, startRowIndex, mode: 'back-sum' };
        groups = findBackSumGroups(startColumn, startRowIndex + 1, startValue, mixEnabled);
        if (el.status) {
            el.status.textContent = 'စမှတ်: Column ' + headers[startColumn] +
                ', Row ' + (startRowIndex + 1) + ' (' + startValue + ') | ' +
                'နောက်ပေါင်းအတွဲ (' + ten + unit + ' / ' + unit + ten + ')' +
                (mixEnabled ? ' | ရောရာ: ပေါင်းလဒ်နောက်ဆုံးဂဏန်း ' + targetLastDigit : '') +
                ' | Group ' + groups.length + ' ခု တွေ့ရှိသည်။ Group တစ်ခုလျှင် Cell ၃ ခုမှ ၄ ခုအထိ ပါဝင်ပြီး Gap တစ်ခုစီကို မူလစမှတ်မှ ပြန်တွက်ထားသည်။';
        }
        if (el.frontRun) el.frontRun.classList.remove('is-active');
        if (el.backRun) el.backRun.classList.remove('is-active');
        if (el.middleRun) el.middleRun.classList.remove('is-active');
        if (el.guRun) el.guRun.classList.remove('is-active');
        if (el.frontSumRun) el.frontSumRun.classList.remove('is-active');
        if (el.backSumRun) el.backSumRun.classList.add('is-active');
        if (el.sameRun) el.sameRun.classList.remove('is-active');
        renderFrequencyTable();
    }

    // လုံးတူ uses all three digits as one number, ignoring digit order.
    // Example: 203 matches 203, 302, 032, 230, 320 and 023.
    // The ရောရာ toggle is intentionally irrelevant to this mode.
    // လုံးတူ mode walks through the full column height, not only the selected row.
    // Gap N means N empty cells between matches, so the distance is N + 1.
    function getSamePositionAtOffset(startColumn, startRowOneBased, offset) {
        const rowCount = tableData.length;
        if (!rowCount) return null;
        const startLinear = startColumn * rowCount + (startRowOneBased - 1);
        const targetLinear = startLinear - offset;
        if (targetLinear < 0) return null;
        return {
            row: targetLinear % rowCount,
            column: Math.floor(targetLinear / rowCount)
        };
    }

    // All three digits match as a multiset; digit order is ignored.
    // Example: 203 matches 203, 302, 032, 230, 320 and 023.
    // This mode intentionally ignores the ရောရာ toggle.
    function findSameGroups(startColumn, startRow, startValue) {
        const targetDigits = startValue.split('').sort().join('');
        const matches = value =>
            /^\d{3}$/.test(value) &&
            value.split('').sort().join('') === targetDigits;

        const found = [];
        const startPosition = { row: startRow - 1, column: startColumn };

        for (let gap = 1; ; gap++) {
            const step = gap + 1;
            const first = getSamePositionAtOffset(startColumn, startRow, step);
            const second = getSamePositionAtOffset(startColumn, startRow, step * 2);
            if (!first || !second) break;

            const basePositions = [startPosition, first, second];
            if (!basePositions.every(position => matches(getCellValue(position)))) continue;

            const positions = basePositions.slice();
            const fourth = getSamePositionAtOffset(startColumn, startRow, step * 3);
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


    function runSameSearch() {
        const el = getElements();
        if (el.estimateToggle && el.estimateToggle.checked) { runEstimateSearch('same'); return; }
        if (!el.column || !el.row || el.column.value === '' || el.row.value === '') {
            if (el.status) el.status.textContent = 'လုံးတူရှာရန် Columns နဲ့ Row နှစ်ခုလုံးကို ရွေးချယ်ပါ။';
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

        activeSearch = { startColumn, startRowIndex, mode: 'same' };
        groups = findSameGroups(startColumn, startRowIndex + 1, startValue);
        if (el.status) {
            el.status.textContent = 'စမှတ်: Column ' + headers[startColumn] +
                ', Row ' + (startRowIndex + 1) + ' (' + startValue + ') | ' +
                'လုံးတူ: ဂဏန်း ၃ လုံး အစီအစဉ်မရွေး တူညီသောအတွဲများ' +
                ' | Group ' + groups.length + ' ခု တွေ့ရှိသည်။ Group တစ်ခုလျှင် Cell ၃ ခုမှ ၄ ခုအထိ ပါဝင်သည်။ ရောရာ မသက်ဆိုင်ပါ။';
        }

        if (el.frontRun) el.frontRun.classList.remove('is-active');
        if (el.backRun) el.backRun.classList.remove('is-active');
        if (el.middleRun) el.middleRun.classList.remove('is-active');
        if (el.guRun) el.guRun.classList.remove('is-active');
        if (el.frontSumRun) el.frontSumRun.classList.remove('is-active');
        if (el.backSumRun) el.backSumRun.classList.remove('is-active');
        if (el.sameRun) el.sameRun.classList.add('is-active');
        renderFrequencyTable();
    }

    function renderEstimateReport() {
        const el = getElements();
        if (!el.report) return;
        el.report.replaceChildren();
        if (!(el.estimateToggle && el.estimateToggle.checked) ||
            !estimateReport || !activeSearch || !activeSearch.estimate) {
            el.report.hidden = true;
            return;
        }
        el.report.hidden = false;
        const modes = [
            ['front', 'ရှေ့'], ['back', 'နောက်'], ['middle', 'လယ်'],
            ['gu', 'ဂွ'], ['front-sum', 'ရှေ့ပေါင်း'],
            ['back-sum', 'နောက်ပေါင်း'], ['same', 'လုံးတူ']
        ];
        const modeBar = document.createElement('div');
        modeBar.className = 'frequency-estimate-mode-report';
        modeBar.style.display = 'flex';
        modeBar.style.flexWrap = 'wrap';
        modeBar.style.gap = '6px';
        modeBar.style.margin = '8px 0';
        modes.forEach(([mode, label]) => {
            const modeGroups = estimateReport.groupsByMode[mode] || [];
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'frequency-mode-button frequency-report-mode-button' +
                (activeSearch.mode === mode ? ' is-active' : '');
            button.textContent = label + ' (' + modeGroups.length + ')';
            button.addEventListener('click', () => {
                activeSearch.mode = mode;
                groups = modeGroups;
                selectedEstimateGroupIndex = null;
                const controls = [
                    [el.frontRun, 'front'], [el.backRun, 'back'], [el.middleRun, 'middle'],
                    [el.guRun, 'gu'], [el.frontSumRun, 'front-sum'],
                    [el.backSumRun, 'back-sum'], [el.sameRun, 'same']
                ];
                controls.forEach(([control, key]) => {
                    if (control) control.classList.toggle('is-active', key === mode);
                });
                if (el.status) el.status.textContent = 'ခန့်မှန်း ON | ' + label +
                    ' | Group ' + groups.length + ' ခု တွေ့ရှိသည်။';
                renderFrequencyTable();
            });
            modeBar.appendChild(button);
        });
        el.report.appendChild(modeBar);

        const groupList = document.createElement('div');
        groupList.className = 'frequency-estimate-group-report';
        groupList.style.display = 'flex';
        groupList.style.flexWrap = 'wrap';
        groupList.style.gap = '6px';
        groupList.style.margin = '6px 0 10px';
        const activeGroups = estimateReport.groupsByMode[activeSearch.mode] || [];
        activeGroups.forEach((group, index) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'frequency-mode-button frequency-report-group-button' +
                (selectedEstimateGroupIndex === index ? ' is-active' : '');
            button.textContent = 'Group ' + (index + 1) + ' · Gap ' + group.gap + ' · ' + group.colorName;
            button.style.borderColor = group.color;
            button.style.backgroundColor = selectedEstimateGroupIndex === index ? group.color : 'transparent';
            button.addEventListener('click', () => {
                selectedEstimateGroupIndex = selectedEstimateGroupIndex === index ? null : index;
                renderFrequencyTable();
            });
            groupList.appendChild(button);
        });
        if (!activeGroups.length) {
            const empty = document.createElement('span');
            empty.className = 'frequency-report-empty';
            empty.textContent = 'ဒီ Mode မှာ Group မတွေ့ပါ။';
            groupList.appendChild(empty);
        }
        el.report.appendChild(groupList);
    }

    function renderFrequencyTable() {
        const el = getElements();
        if (!el.content || typeof headers === 'undefined' || typeof tableData === 'undefined') return;
        renderEstimateReport();
        el.content.replaceChildren();
        const visibleGroups = selectedEstimateGroupIndex === null
            ? groups
            : (groups[selectedEstimateGroupIndex] ? [groups[selectedEstimateGroupIndex]] : []);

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

        if (visibleGroups.length) {
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('class', 'frequency-lines');
            const width = Math.max(inner.scrollWidth, table.scrollWidth);
            const height = Math.max(inner.scrollHeight, table.scrollHeight);
            svg.setAttribute('width', String(width));
            svg.setAttribute('height', String(height));
            svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
            const innerRect = inner.getBoundingClientRect();

            visibleGroups.forEach(group => {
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
        if (visibleGroups.length) {
            note.textContent = 'ပြသနေသော Group ' + visibleGroups.length + ' ခု — ' +
                visibleGroups.map(group => 'Gap ' + group.gap + ' / Cell ' + group.positions.length + ' ခု (' + group.colorName + ')').join('၊ ');
        } else {
            note.textContent = 'ရှာဖွေရလဒ် မရှိသေးပါ။ Columns နဲ့ Row ကိုရွေးပြီး ရှေ့၊ နောက်၊ လယ် သို့မဟုတ် ဂွ ကိုနှိပ်ပါ။';
        }
        el.content.appendChild(note);
    }

    // Dedicated Gu search path, isolated from front/back/middle modes.
    // Estimate mode uses the selected cell only as a gap origin. Its value is never read.
    function getEstimateKey(value, mode, mixEnabled) {
        if (!/^\d{3}$/.test(value)) return null;
        if (mode === 'front') return value[0];
        if (mode === 'back') return value[2];
        if (mode === 'middle') return value[1];
        if (mode === 'same') return value.split('').sort().join('');
        let pair;
        if (mode === 'gu') pair = [value[0], value[2]];
        else if (mode === 'front-sum') pair = [value[0], value[1]];
        else if (mode === 'back-sum') pair = [value[1], value[2]];
        else return null;
        if (mixEnabled) return String(Number(pair[0]) + Number(pair[1]));
        return pair.sort().join('');
    }

    function findEstimateGroups(startColumn, startRow, mode, mixEnabled) {
        const found = [];
        const startPosition = { row: startRow - 1, column: startColumn };
        const sameMode = mode === 'same';
        for (let gap = 1; ; gap++) {
            const step = sameMode ? gap + 1 : gap;
            const first = sameMode
                ? getSamePositionAtOffset(startColumn, startRow, step)
                : getPositionForGap(startColumn, startRow, step);
            const second = sameMode
                ? getSamePositionAtOffset(startColumn, startRow, step * 2)
                : getPositionForGap(startColumn, startRow, step * 2);
            if (!first || !second) break;
            const targetKey = getEstimateKey(getCellValue(first), mode, mixEnabled);
            const secondKey = getEstimateKey(getCellValue(second), mode, mixEnabled);
            if (targetKey === null || secondKey === null || targetKey !== secondKey) continue;
            const positions = [startPosition, first, second];
            const fourth = sameMode
                ? getSamePositionAtOffset(startColumn, startRow, step * 3)
                : getPositionForGap(startColumn, startRow, step * 3);
            if (fourth && getEstimateKey(getCellValue(fourth), mode, mixEnabled) === targetKey) {
                positions.push(fourth);
            }
            const colorIndex = found.length % GROUP_COLORS.length;
            found.push({
                gap, positions, values: positions.slice(1).map(getCellValue),
                color: GROUP_COLORS[colorIndex], colorName: GROUP_NAMES[colorIndex],
                estimateKey: targetKey
            });
        }
        return found;
    }

    function runEstimateSearch(mode) {
        const el = getElements();
        if (!el.column || !el.row || el.column.value === '' || el.row.value === '') {
            if (el.status) el.status.textContent = 'ခန့်မှန်းရှာရန် Columns နဲ့ Row နှစ်ခုလုံးကို ရွေးချယ်ပါ။';
            return;
        }
        const startColumn = Number(el.column.value);
        const startRowIndex = Number(el.row.value);
        const mixEnabled = Boolean(el.mixToggle && el.mixToggle.checked);
        activeSearch = { startColumn, startRowIndex, mode, estimate: true };
        const labels = {
            front: 'ရှေ့', back: 'နောက်', middle: 'လယ်', gu: 'ဂွ',
            'front-sum': 'ရှေ့ပေါင်း', 'back-sum': 'နောက်ပေါင်း', same: 'လုံးတူ'
        };
        const groupsByMode = {};
        Object.keys(labels).forEach(modeKey => {
            groupsByMode[modeKey] = findEstimateGroups(startColumn, startRowIndex + 1, modeKey, mixEnabled);
        });
        estimateReport = { groupsByMode };
        selectedEstimateGroupIndex = null;
        groups = groupsByMode[mode];
        const modeButtons = [
            [el.frontRun, 'front'], [el.backRun, 'back'], [el.middleRun, 'middle'],
            [el.guRun, 'gu'], [el.frontSumRun, 'front-sum'],
            [el.backSumRun, 'back-sum'], [el.sameRun, 'same']
        ];
        modeButtons.forEach(([button, buttonMode]) => {
            if (button) button.classList.toggle('is-active', buttonMode === mode);
        });
        if (el.status) {
            const mixText = ['gu', 'front-sum', 'back-sum'].includes(mode)
                ? (mixEnabled ? ' | ရောရာ ON: သက်ဆိုင်ရာ ဂဏန်းနှစ်လုံး ပေါင်းလဒ်အပြည့်တူ' : ' | ရောရာ OFF: အတွဲအစဉ်မရွေး တူ')
                : '';
            el.status.textContent = 'ခန့်မှန်း ON | စမှတ်: Column ' + headers[startColumn] +
                ', Row ' + (startRowIndex + 1) + ' (Gap အတွက်သာ၊ Number မယူပါ) | ' +
                labels[mode] + mixText + ' | Group ' + groups.length +
                ' ခု တွေ့ရှိသည်။ စမှတ်မပါသော ကျန် Cell ၂ ခု သို့မဟုတ် ၃ ခုကိုသာ နှိုင်းယှဉ်ထားသည်။';
        }
        renderFrequencyTable();
    }

    function runGuSearch() {
        const el = getElements();
        if (el.estimateToggle && el.estimateToggle.checked) { runEstimateSearch('gu'); return; }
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
        if (el.backSumRun) el.backSumRun.classList.remove('is-active');
        if (el.sameRun) el.sameRun.classList.remove('is-active');
        renderFrequencyTable();
    }

    // Dedicated front-sum mode; kept separate from front/back/middle/Gu.
    function runFrontSumSearch() {
        const el = getElements();
        if (el.estimateToggle && el.estimateToggle.checked) { runEstimateSearch('front-sum'); return; }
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
        if (el.frontSumRun) el.frontSumRun.classList.add('is-active');
        if (el.backSumRun) el.backSumRun.classList.remove('is-active');
        if (el.sameRun) el.sameRun.classList.remove('is-active');
        renderFrequencyTable();
    }

    function runSearch(mode) {
        const estimateToggle = getElements().estimateToggle;
        if (estimateToggle && estimateToggle.checked) { runEstimateSearch(mode); return; }
        if (mode === 'gu') { runGuSearch(); return; }
        if (mode === 'front-sum') { runFrontSumSearch(); return; }
        if (mode === 'back-sum') { runBackSumSearch(); return; }
        if (mode === 'same') { runSameSearch(); return; }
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
        estimateReport = null;
        selectedEstimateGroupIndex = null;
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
        if (el.backSumRun) el.backSumRun.classList.remove('is-active');
        if (el.sameRun) el.sameRun.classList.remove('is-active');
        renderFrequencyTable();
    }

    function clearResults() {
        groups = [];
        activeSearch = null;
        estimateReport = null;
        selectedEstimateGroupIndex = null;
        const el = getElements();
        if (el.status) el.status.textContent = 'ရလဒ်ရှင်းလင်းပြီးပါပြီ။ Columns နဲ့ Row ကိုရွေးပြီး ရှေ့ သို့မဟုတ် နောက် ကိုနှိပ်ပါ။';
        renderFrequencyTable();
    }

    function downloadFrequencyPng() {
        const el = getElements();
        const table = el.content ? el.content.querySelector('table') : null;
        if (!table) {
            if (el.downloadStatus) el.downloadStatus.textContent = 'အကြိမ်ရေ Table မရှိသေးပါ။';
            return;
        }
        if (el.downloadButton) {
            el.downloadButton.disabled = true;
            el.downloadButton.textContent = 'ပုံ ပြင်ဆင်နေသည်...';
        }
        if (el.downloadStatus) el.downloadStatus.textContent = '4K PNG ပုံကို ပြင်ဆင်နေသည်။';

        let svgUrl = '';
        try {
            // Draw the table as native SVG shapes and text only. This avoids
            // embedding external page resources and keeps the canvas exportable.
            const rows = Array.from(table.querySelectorAll('tr'));
            if (!rows.length) throw new Error('Table Row မတွေ့ပါ။');

            const cellMetrics = rows.map(row => Array.from(row.children).map(cell => {
                const rect = cell.getBoundingClientRect();
                const style = window.getComputedStyle(cell);
                return {
                    text: cell.textContent || '',
                    width: Math.max(1, rect.width),
                    height: Math.max(1, rect.height),
                    background: style.backgroundColor || '#ffffff',
                    color: style.color || '#000000',
                    fontSize: parseFloat(style.fontSize) || 12,
                    fontWeight: style.fontWeight || '400',
                    fontFamily: style.fontFamily || 'Arial, sans-serif',
                    borderColor: style.borderColor || '#444444',
                    borderWidth: Math.max(0.5, parseFloat(style.borderTopWidth) || 1)
                };
            }));

            const tableWidth = Math.ceil(Math.max(...cellMetrics.map(row =>
                row.reduce((sum, cell) => sum + cell.width, 0)
            )));
            const tableHeight = Math.ceil(cellMetrics.reduce((sum, row) =>
                sum + Math.max(...row.map(cell => cell.height), 1), 0
            ));
            if (!tableWidth || !tableHeight) throw new Error('Table အရွယ်အစားကို မဖတ်နိုင်ပါ။');

            const padding = 24;
            const svgWidth = tableWidth + padding * 2;
            const svgHeight = tableHeight + padding * 2;
            const outputHeight = Math.ceil(svgHeight * 3840 / svgWidth);
            if (outputHeight > 32767) {
                throw new Error('Table အလွန်ရှည်နေသောကြောင့် ပုံတစ်ပုံတည်းဖြင့် 4K PNG ထုတ်ရန် Browser အမြင့်ကန့်သတ်ချက်ကို ကျော်နေသည်။');
            }

            const ns = 'http://www.w3.org/2000/svg';
            const svg = document.createElementNS(ns, 'svg');
            svg.setAttribute('xmlns', ns);
            svg.setAttribute('width', '3840');
            svg.setAttribute('height', String(outputHeight));
            svg.setAttribute('viewBox', '0 0 ' + svgWidth + ' ' + svgHeight);

            const background = document.createElementNS(ns, 'rect');
            background.setAttribute('x', '0');
            background.setAttribute('y', '0');
            background.setAttribute('width', String(svgWidth));
            background.setAttribute('height', String(svgHeight));
            background.setAttribute('fill', '#ffffff');
            svg.appendChild(background);

            let y = padding;
            cellMetrics.forEach(row => {
                let x = padding;
                const rowHeight = Math.max(...row.map(cell => cell.height), 1);
                row.forEach(cell => {
                    const rect = document.createElementNS(ns, 'rect');
                    rect.setAttribute('x', String(x));
                    rect.setAttribute('y', String(y));
                    rect.setAttribute('width', String(cell.width));
                    rect.setAttribute('height', String(rowHeight));
                    rect.setAttribute('fill', cell.background);
                    rect.setAttribute('stroke', cell.borderColor);
                    rect.setAttribute('stroke-width', String(cell.borderWidth));
                    svg.appendChild(rect);

                    if (cell.text) {
                        const textNode = document.createElementNS(ns, 'text');
                        textNode.setAttribute('x', String(x + cell.width / 2));
                        textNode.setAttribute('y', String(y + rowHeight / 2));
                        textNode.setAttribute('fill', cell.color);
                        textNode.setAttribute('font-family', cell.fontFamily);
                        textNode.setAttribute('font-size', String(cell.fontSize));
                        textNode.setAttribute('font-weight', cell.fontWeight);
                        textNode.setAttribute('text-anchor', 'middle');
                        textNode.setAttribute('dominant-baseline', 'middle');
                        textNode.textContent = cell.text;
                        svg.appendChild(textNode);
                    }
                    x += cell.width;
                });
                y += rowHeight;
            });

            const liveLines = el.content.querySelector('.frequency-lines');
            if (liveLines) {
                Array.from(liveLines.children).forEach(sourceLine => {
                    const line = document.createElementNS(ns, 'line');
                    ['x1', 'y1', 'x2', 'y2', 'stroke', 'stroke-width', 'stroke-linecap'].forEach(name => {
                        const value = sourceLine.getAttribute(name);
                        if (value !== null) line.setAttribute(name, value);
                    });
                    line.setAttribute('transform', 'translate(' + padding + ' ' + padding + ')');
                    svg.appendChild(line);
                });
            }

            const serialized = new XMLSerializer().serializeToString(svg);
            const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
            svgUrl = URL.createObjectURL(svgBlob);

            const image = new Image();
            image.onload = () => {
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = 3840;
                    canvas.height = outputHeight;
                    const context = canvas.getContext('2d');
                    if (!context) throw new Error('PNG Canvas ကို ဖန်တီးမရပါ။');
                    context.fillStyle = '#ffffff';
                    context.fillRect(0, 0, canvas.width, canvas.height);
                    context.imageSmoothingEnabled = true;
                    context.imageSmoothingQuality = 'high';
                    context.drawImage(image, 0, 0, canvas.width, canvas.height);

                    canvas.toBlob(blob => {
                        if (!blob) {
                            if (el.downloadStatus) el.downloadStatus.textContent = 'PNG ဖိုင် မထုတ်နိုင်ပါ။';
                            return;
                        }
                        const pngUrl = URL.createObjectURL(blob);
                        const link = document.createElement('a');
                        link.href = pngUrl;
                        link.download = 'frequency-table-4k.png';
                        document.body.appendChild(link);
                        link.click();
                        link.remove();
                        setTimeout(() => URL.revokeObjectURL(pngUrl), 1500);
                        if (el.downloadStatus) el.downloadStatus.textContent =
                            '4K PNG သိမ်းပြီးပါပြီ — 3840 × ' + outputHeight + ' pixels။';
                    }, 'image/png');
                } catch (error) {
                    if (el.downloadStatus) el.downloadStatus.textContent =
                        error && error.message ? error.message : 'PNG ဖိုင် မထုတ်နိုင်ပါ။';
                } finally {
                    if (svgUrl) URL.revokeObjectURL(svgUrl);
                    if (el.downloadButton) {
                        el.downloadButton.disabled = false;
                        el.downloadButton.textContent = '4K PNG Download';
                    }
                }
            };
            image.onerror = () => {
                if (el.downloadStatus) el.downloadStatus.textContent = 'SVG ပုံ Render မလုပ်နိုင်ပါ။';
                if (svgUrl) URL.revokeObjectURL(svgUrl);
                if (el.downloadButton) {
                    el.downloadButton.disabled = false;
                    el.downloadButton.textContent = '4K PNG Download';
                }
            };
            image.src = svgUrl;
        } catch (error) {
            if (el.downloadStatus) el.downloadStatus.textContent =
                error && error.message ? error.message : 'Download မအောင်မြင်ပါ။';
            if (svgUrl) URL.revokeObjectURL(svgUrl);
            if (el.downloadButton) {
                el.downloadButton.disabled = false;
                el.downloadButton.textContent = '4K PNG Download';
            }
        }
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
        if (el.backSumRun) el.backSumRun.addEventListener('click', runBackSumSearch);
        if (el.sameRun) el.sameRun.addEventListener('click', runSameSearch);
        if (el.mixToggle) el.mixToggle.addEventListener('change', () => {
            if (activeSearch) runSearch(activeSearch.mode);
        });
        if (el.estimateToggle) el.estimateToggle.addEventListener('change', () => {
            estimateReport = null;
            selectedEstimateGroupIndex = null;
            if (activeSearch) runSearch(activeSearch.mode);
            else renderFrequencyTable();
        });
        el.clear.addEventListener('click', clearResults);
        if (el.downloadButton) el.downloadButton.addEventListener('click', downloadFrequencyPng);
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