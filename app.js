// ==========================================
// رابط Google Apps Script
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwqTuKtRQl6qiS1JWHb8xDIZTCcmAHB0M4-Ir_fcTkjYbx_PxWwYbEueMwO0G7Pdckf/exec';
// ==========================================

let customers = [];
let debts = [];

const modal = new bootstrap.Modal(document.getElementById('addDebtModal'));
const editEntityModal = new bootstrap.Modal(document.getElementById('editEntityModal'));

function setLoadingState(isLoading) {
    const el = document.getElementById('loading');
    if (el) el.style.display = isLoading ? 'inline-block' : 'none';
}

function getTodayDate() {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

function formatDateDisplay(dateValue) {
    if (!dateValue) return '';
    if (typeof dateValue === 'string' && dateValue.includes('T')) {
        const parsedDate = new Date(dateValue);
        if (!isNaN(parsedDate.getTime())) {
            const yyyy = parsedDate.getFullYear();
            const mm = String(parsedDate.getMonth() + 1).padStart(2, '0');
            const dd = String(parsedDate.getDate()).padStart(2, '0');
            return `${yyyy}-${mm}-${dd}`;
        }
        return dateValue.split('T')[0];
    }
    return String(dateValue).replace(/^'/, '').trim();
}

// ==========================================
// 1. جلب البيانات وعرض الجدول الرئيسي
// ==========================================

async function fetchData() {
    setLoadingState(true);
    try {
        const response = await fetch(SCRIPT_URL);
        const data = await response.json();

        customers = data.customers || [];
        debts = data.debts || [];

        // مشاركة البيانات مع تبويب الإدارة
        window.customers = customers;
        window.debts = debts;

        populateCustomerSelect();

        // تعبئة قائمة الأصناف السابقة في الـ datalist
        const itemsList = document.getElementById('itemsList');
        if (itemsList) {
            itemsList.innerHTML = '';
            if (data.uniqueItems) {
                data.uniqueItems.forEach((item) => {
                    itemsList.innerHTML += `<option value="${item}">`;
                });
            }
        }

        renderTable();
        updateDashboardStats();

        if (document.getElementById('admin-pane')?.classList.contains('active')) {
            renderAdminPanels();
        }
    } catch (error) {
        console.error('خطأ في جلب البيانات:', error);
        alert('حدث خطأ أثناء الاتصال بقوقل شيت.');
    } finally {
        setLoadingState(false);
    }
}

function renderTable() {
    const tbody = document.getElementById('debtTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const groupedData = [];

    debts.forEach((debt) => {
        const rawDate = debt.date || debt.Date || debt['تاريخ الشراء'] || debt['التاريخ'] || '';
        const cleanDate = formatDateDisplay(rawDate);

        let customerGroup = groupedData.find((g) => String(g.customerId) === String(debt.customerId));
        if (!customerGroup) {
            const customerInfo = customers.find((c) => String(c.id) === String(debt.customerId));
            customerGroup = {
                customerId: debt.customerId,
                customerName: customerInfo ? customerInfo.name : 'غير معروف',
                dates: [],
            };
            groupedData.push(customerGroup);
        }

        let dateGroup = customerGroup.dates.find((d) => d.date === cleanDate);
        if (!dateGroup) {
            dateGroup = {
                date: cleanDate,
                notes: debt.notes || '',
                items: [],
            };
            customerGroup.dates.push(dateGroup);
        }

        dateGroup.items.push({ name: debt.itemName, price: debt.price });

        if (debt.notes && dateGroup.notes !== debt.notes) {
            dateGroup.notes = dateGroup.notes ? `${dateGroup.notes} | ${debt.notes}` : debt.notes;
        }
    });

    let customerIndex = 1;

    groupedData.forEach((customerGroup) => {
        let totalCustomerItems = 0;
        customerGroup.dates.forEach((dateGroup) => {
            totalCustomerItems += dateGroup.items.length;
        });

        let isFirstCustomerRow = true;

        customerGroup.dates.forEach((dateGroup) => {
            let isFirstDateRow = true;

            dateGroup.items.forEach((item) => {
                const tr = document.createElement('tr');

                if (isFirstCustomerRow) {
                    tr.innerHTML += `<td rowspan="${totalCustomerItems}" class="merged-cell">${customerIndex}</td>`;
                    tr.innerHTML += `<td rowspan="${totalCustomerItems}" class="merged-cell fw-bold">${customerGroup.customerName}</td>`;
                    isFirstCustomerRow = false;
                }

                tr.innerHTML += `<td>${item.name}</td>`;
                tr.innerHTML += `<td>${item.price}</td>`;

                if (isFirstDateRow) {
                    tr.innerHTML += `<td rowspan="${dateGroup.items.length}" class="merged-cell date-cell">${dateGroup.date || '—'}</td>`;
                    tr.innerHTML += `<td rowspan="${dateGroup.items.length}" class="merged-cell">${dateGroup.notes || ''}</td>`;
                    isFirstDateRow = false;
                }

                tbody.appendChild(tr);
            });
        });
        customerIndex++;
    });
}

function updateDashboardStats() {
    let totalAmount = 0;
    debts.forEach((d) => {
        const price = parseFloat(String(d.price).replace(/[^0-9.-]+/g, ''));
        if (!isNaN(price)) totalAmount += price;
    });

    const totalAmountEl = document.getElementById('statTotalAmount');
    const totalCustomersEl = document.getElementById('statTotalCustomers');
    const totalItemsEl = document.getElementById('statTotalItems');

    if (totalAmountEl) totalAmountEl.innerText = totalAmount.toLocaleString('ar-EG');
    if (totalCustomersEl) totalCustomersEl.innerText = customers.length;
    if (totalItemsEl) totalItemsEl.innerText = debts.length;
}

// ==========================================
// 2. إضافة فاتورة دين جديدة
// ==========================================

function openAddModal() {
    document.getElementById('addDebtForm').reset();
    document.getElementById('itemsContainer').innerHTML = '';
    document.getElementById('debtDate').value = getTodayDate();

    populateCustomerSelect();
    addItemRow();
    handleCustomerChange();

    modal.show();
}

function populateCustomerSelect() {
    const select = document.getElementById('customerSelect');
    if (!select) return;
    select.innerHTML = '<option value="new">+ إضافة عميل جديد...</option>';
    customers.forEach((c) => {
        select.innerHTML += `<option value="${c.id}">${c.name}</option>`;
    });
}

function handleCustomerChange() {
    const select = document.getElementById('customerSelect');
    const newNameInput = document.getElementById('newCustomerName');

    if (select.value === 'new') {
        newNameInput.classList.remove('d-none');
        newNameInput.required = true;
    } else {
        newNameInput.classList.add('d-none');
        newNameInput.required = false;
        newNameInput.value = '';
    }
}

function addItemRow() {
    const container = document.getElementById('itemsContainer');
    const row = document.createElement('div');
    row.className = 'row mb-2 item-row align-items-center';
    row.innerHTML = `
        <div class="col-5">
            <input type="text" list="itemsList" class="form-control item-name" placeholder="اسم الصنف (اختر أو اكتب جديد)" required>
        </div>
        <div class="col-4">
            <input type="number" class="form-control item-price" placeholder="السعر" min="1" required>
        </div>
        <div class="col-3">
            <button type="button" class="btn btn-danger btn-sm w-100 fw-bold" onclick="this.closest('.item-row').remove()">حذف</button>
        </div>
    `;
    container.appendChild(row);
}

async function saveDebt() {
    const customerSelect = document.getElementById('customerSelect');
    const customerId = customerSelect.value;
    let customerName = '';

    if (customerId === 'new') {
        customerName = document.getElementById('newCustomerName').value.trim();
        if (!customerName) {
            alert('يرجى إدخال اسم العميل الجديد');
            return;
        }
    }

    const date = document.getElementById('debtDate').value;
    const notes = document.getElementById('debtNotes').value.trim();

    const itemRows = document.querySelectorAll('.item-row');
    const items = [];
    let isValid = true;

    itemRows.forEach((row) => {
        const name = row.querySelector('.item-name').value.trim();
        const price = parseFloat(row.querySelector('.item-price').value);

        if (!name || isNaN(price)) {
            isValid = false;
        } else {
            items.push({ name, price });
        }
    });

    if (!isValid || items.length === 0) {
        alert('يرجى التأكد من إدخال اسم وسعر كل صنف بشكل صحيح.');
        return;
    }

    const payload = {
        action: 'add',
        customerId,
        customerName,
        date,
        notes,
        items,
    };

    const saveBtn = document.getElementById('saveBtn');
    const originalText = saveBtn.innerHTML;
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> جاري الحفظ...';

    try {
        const response = await fetch(SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify(payload),
            headers: {
                'Content-Type': 'text/plain;charset=utf-8',
            },
        });

        const responseText = await response.text();

        try {
            const result = JSON.parse(responseText);
            if (result.success) {
                modal.hide();
                await fetchData();
            } else {
                alert('خطأ من قوقل شيت: ' + result.message);
            }
        } catch (e) {
            alert('حدث خطأ في استجابة الخادم. تأكد من صحة الرابط ومنشور للجميع (Anyone).');
            console.error('Response text:', responseText);
        }
    } catch (error) {
        console.error(error);
        alert('فشل الاتصال بالخادم. تأكد من صحة الرابط أو اتصال الإنترنت.');
    } finally {
        saveBtn.disabled = false;
        saveBtn.innerHTML = originalText;
    }
}

// ==========================================
// 3. تبويب الإدارة (تعديل وحذف العملاء والأصناف)
// ==========================================

function openEditEntityModal(type, oldValue, currentName) {
    document.getElementById('editEntityType').value = type;
    document.getElementById('editEntityOldValue').value = oldValue;
    document.getElementById('editEntityNewName').value = currentName;

    if (type === 'customer') {
        document.getElementById('editEntityTitle').innerHTML = '<i class="bi bi-pencil-square me-2"></i>تعديل بيانات العميل';
        document.getElementById('editEntityLabel').textContent = 'اسم العميل الجديد';
    } else {
        document.getElementById('editEntityTitle').innerHTML = '<i class="bi bi-pencil-square me-2"></i>تعديل اسم الصنف في جميع القيود';
        document.getElementById('editEntityLabel').textContent = 'اسم الصنف الجديد';
    }

    editEntityModal.show();
}

async function submitEntityEdit() {
    const type = document.getElementById('editEntityType').value;
    const oldValue = document.getElementById('editEntityOldValue').value;
    const oldName = oldValue;
    const newName = document.getElementById('editEntityNewName').value.trim();
    const btn = document.getElementById('confirmEditEntityBtn');

    if (!newName) {
        alert('يرجى إدخال الاسم الجديد');
        return;
    }

    const payload = type === 'customer'
        ? { action: 'updateCustomer', customerId: oldValue, newName }
        : { action: 'updateItem', oldName, newName };

    const originalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> جاري الحفظ...';
    setLoadingState(true);

    try {
        const response = await fetch(SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify(payload),
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        });
        const result = await response.json();
        if (!result.success) {
            throw new Error(result.message || 'فشل التعديل');
        }
        editEntityModal.hide();
        await fetchData();
        renderAdminPanels();
    } catch (err) {
        alert('حدث خطأ أثناء التعديل: ' + err.message);
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalHtml;
        setLoadingState(false);
    }
}

async function handleDeleteCustomer(customerId, customerName) {
    const confirmed = confirm(
        `هل تريد حذف العميل "${customerName}"؟\n\nاضغط (موافق) لحذف العميل مع جميع ديونه المرتبطة، أو (إلغاء) لإيقاف العملية.`
    );
    if (!confirmed) return;

    setLoadingState(true);
    try {
        const response = await fetch(SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({
                action: 'deleteCustomer',
                customerId,
                deleteRelatedDebts: true,
            }),
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        });
        const result = await response.json();
        if (!result.success) {
            throw new Error(result.message || 'فشل حذف العميل');
        }
        await fetchData();
        renderAdminPanels();
    } catch (err) {
        alert('حدث خطأ أثناء الحذف: ' + err.message);
    } finally {
        setLoadingState(false);
    }
}

async function handleDeleteItem(itemName) {
    const confirmed = confirm(`هل أنت متأكد من حذف الصنف "${itemName}" من جميع سجلات الديون؟`);
    if (!confirmed) return;

    setLoadingState(true);
    try {
        const response = await fetch(SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({
                action: 'deleteItem',
                itemName,
            }),
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        });
        const result = await response.json();
        if (!result.success) {
            throw new Error(result.message || 'فشل حذف الصنف');
        }
        await fetchData();
        renderAdminPanels();
    } catch (err) {
        alert('حدث خطأ أثناء الحذف: ' + err.message);
    } finally {
        setLoadingState(false);
    }
}

function renderAdminCustomers() {
    const tbody = document.getElementById('adminCustomersBody');
    const query = (document.getElementById('adminCustomerSearch')?.value || '').trim().toLowerCase();
    if (!tbody) return;

    const list = customers.filter((c) =>
        !query || String(c.name || '').toLowerCase().includes(query) || String(c.id || '').toLowerCase().includes(query)
    );

    if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" class="text-muted py-4">لا توجد بيانات عملاء مطابقة</td></tr>';
        return;
    }

    tbody.innerHTML = list.map((c) => {
        const safeName = String(c.name || '').replace(/'/g, "\\'");
        return `
            <tr>
                <td><span class="badge bg-secondary-subtle text-dark">${c.id}</span></td>
                <td class="fw-bold">${c.name}</td>
                <td>
                    <div class="d-flex justify-content-center gap-1">
                        <button class="btn btn-sm btn-outline-primary" title="تعديل" onclick="openEditEntityModal('customer', '${c.id}', '${safeName}')">
                            <i class="bi bi-pencil"></i>
                        </button>
                        <button class="btn btn-sm btn-outline-danger" title="حذف" onclick="handleDeleteCustomer('${c.id}', '${safeName}')">
                            <i class="bi bi-trash"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

function renderAdminItems() {
    const tbody = document.getElementById('adminItemsBody');
    const query = (document.getElementById('adminItemSearch')?.value || '').trim().toLowerCase();
    if (!tbody) return;

    const countsMap = new Map();
    debts.forEach((d) => {
        const name = String(d.itemName || '').trim();
        if (name) countsMap.set(name, (countsMap.get(name) || 0) + 1);
    });

    const itemsArray = Array.from(countsMap.entries())
        .map(([name, count]) => ({ name, count }))
        .filter((item) => !query || item.name.toLowerCase().includes(query));

    if (itemsArray.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" class="text-muted py-4">لا توجد أصناف مطابقة</td></tr>';
        return;
    }

    tbody.innerHTML = itemsArray.map((item) => {
        const safeName = item.name.replace(/'/g, "\\'");
        return `
            <tr>
                <td class="fw-bold">${item.name}</td>
                <td><span class="badge bg-success-subtle text-success-emphasis">${item.count}</span></td>
                <td>
                    <div class="d-flex justify-content-center gap-1">
                        <button class="btn btn-sm btn-outline-primary" title="تعديل" onclick="openEditEntityModal('item', '${safeName}', '${safeName}')">
                            <i class="bi bi-pencil"></i>
                        </button>
                        <button class="btn btn-sm btn-outline-danger" title="حذف" onclick="handleDeleteItem('${safeName}')">
                            <i class="bi bi-trash"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

function renderAdminPanels() {
    renderAdminCustomers();
    renderAdminItems();
}

// ==========================================
// 4. البحث الفوري وتشغيل التطبيق
// ==========================================

function setupTableSearch() {
    const tableBody = document.getElementById('debtTableBody');
    const searchInput = document.getElementById('tableSearchInput');
    if (!tableBody || !searchInput) return;

    searchInput.addEventListener('input', function () {
        const query = this.value.trim().toLowerCase();
        const rows = Array.from(tableBody.querySelectorAll('tr'));

        if (!query) {
            rows.forEach((r) => (r.style.display = ''));
            return;
        }

        let currentGroup = [];
        const groups = [];

        rows.forEach((row) => {
            const rowspanCell = row.querySelector('td[rowspan]');
            if (rowspanCell || currentGroup.length === 0) {
                if (currentGroup.length > 0) groups.push(currentGroup);
                currentGroup = [row];
            } else if (row.querySelectorAll('td').length < 6) {
                currentGroup.push(row);
            } else {
                groups.push(currentGroup);
                currentGroup = [row];
            }
        });
        if (currentGroup.length > 0) groups.push(currentGroup);

        groups.forEach((group) => {
            const groupText = group.map((r) => r.innerText.toLowerCase()).join(' ');
            const isMatch = groupText.includes(query);
            group.forEach((r) => (r.style.display = isMatch ? '' : 'none'));
        });
    });
}

document.addEventListener('DOMContentLoaded', () => {
    setupTableSearch();
    fetchData();
});