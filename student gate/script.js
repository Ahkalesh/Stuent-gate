  // ==========================================
        // إعدادات Firebase
        // ==========================================
        const firebaseConfig = {
    apiKey: "AIzaSyA67CphBZD7u44QwOc2-WOKT7MQG3jm8EQ",
    authDomain: "first-63ac0.firebaseapp.com",
    projectId: "first-63ac0",
    storageBucket: "first-63ac0.firebasestorage.app",
    messagingSenderId: "754740377883",
    appId: "1:754740377883:web:1e24fba51a0e743f75fbbe"
  };

        firebase.initializeApp(firebaseConfig);
        const db = firebase.firestore();

        // متغيرات النظام
        let currentUser = null;
        let isAdmin = false;
        let allVisitors = [];
        let visitorsUnsubscribe = null;

        const colleges = {
            'info': 'كلية هندسة معلوماتية', 'civil': 'كلية هندسة مدنية', 'arch': 'كلية هندسة عمارة',
            'management': 'كلية ادارة اعمال', 'arts': 'كلية الفنون', 'dentistry': 'كلية طب اسنان',
            'pharmacy': 'كلية الصيدلة', 'law': 'كلية الحقوق'
        };

        // ==========================================
        // إدارة تسجيل الدخول (Client-Side Simulation)
        // ==========================================

        function checkSession() {
            document.body.classList.remove('role-admin', 'role-college', 'role-gatekeeper');

            if (currentUser) {
                document.body.classList.add(`role-${currentUser.role}`);
                document.getElementById('loginScreen').style.display = 'none';
                document.getElementById('dashboardScreen').style.display = 'block';
                
                const name = isAdmin ? 'المدير العام' : currentUser.name;
                document.getElementById('displayUserName').innerHTML = `<i class="fas fa-${isAdmin?'user-shield':'user'}"></i> ${name}`;
                
                // إظهار لوحة المدير فقط إذا كان مديراً
                if(isAdmin) {
                    document.getElementById('adminUserPanel').classList.remove('hidden');
                    loadUsers();
                } else {
                    const adminPanel = document.getElementById('adminUserPanel');
                    if (adminPanel) adminPanel.classList.add('hidden');
                }

                // إظهار نموذج التسجيل فقط للكليات
                if (currentUser.role === 'college') {
                    document.getElementById('visitorForm').parentElement.style.display = 'block';
                    const collegeSelect = document.getElementById('college');
                    collegeSelect.value = currentUser.college || '';
                    collegeSelect.disabled = true;
                } else {
                    document.getElementById('visitorForm').parentElement.style.display = 'none';
                }

                // إخفاء لوحة عرض الطلبات من حساب الكليات
                if (currentUser.role === 'college') {
                    const visitorCard = document.getElementById('visitorTableCard');
                    if (visitorCard) visitorCard.classList.add('hidden');
                }

                const gatekeeperFilter = document.getElementById('gatekeeperFilter');
                const filterDate = document.getElementById('filterDate');
                if (currentUser.role === 'gatekeeper') {
                    gatekeeperFilter.style.display = 'flex';
                    filterDate.value = '';
                } else {
                    gatekeeperFilter.style.display = 'none';
                    filterDate.value = '';
                }

                if (currentUser.role !== 'college') {
                    const collegeSelect = document.getElementById('college');
                    collegeSelect.disabled = false;
                    collegeSelect.value = '';
                }

                loadVisitors();
                cleanupOldRequests(); // تنظيف الطلبات القديمة
            } else {
                document.body.classList.remove('role-admin', 'role-college', 'role-gatekeeper');
                document.getElementById('loginScreen').style.display = 'flex';
                document.getElementById('dashboardScreen').style.display = 'none';
            }
        }

        async function login() {
            const username = document.getElementById('username').value;
            const password = document.getElementById('password').value;

            if (username === 'admin' && password === '123') {
                currentUser = {role: 'admin', name: 'المدير العام'};
                isAdmin = true;
                showToast('تم تسجيل الدخول كمدير', 'success');
                checkSession();
                return;
            }

            try {
                const userSnap = await db.collection('users').where('username', '==', username).where('password', '==', password).get();
                if (!userSnap.empty) {
                    const userDoc = userSnap.docs[0];
                    currentUser = {id: userDoc.id, ...userDoc.data()};
                    isAdmin = currentUser.role === 'admin';
                    showToast('تم تسجيل الدخول بنجاح', 'success');
                    checkSession();
                } else {
                    showToast('بيانات الدخول خاطئة', 'error');
                }
            } catch (error) {
                showToast('خطأ في تسجيل الدخول', 'error');
            }
        }

        function logout() {
            currentUser = null;
            isAdmin = false;
            document.body.classList.remove('role-admin', 'role-college', 'role-gatekeeper');
            checkSession();
            document.getElementById('visitorForm').reset();
        }

        // ==========================================
        // منطق تسجيل الزوار
        // ==========================================
        document.getElementById('visitorForm').addEventListener('submit', async function(e) {
            e.preventDefault();

            const visitDate = document.getElementById('visitDate').value;
            const day = new Date(visitDate).toLocaleDateString('ar', {weekday: 'long'});
            const collegeValue = currentUser && currentUser.role === 'college'
                ? currentUser.college
                : document.getElementById('college').value;

            const rawNames = document.getElementById('visitorNames').value;
            const cleanedNames = rawNames
                .split(/[,\n\r]+/)
                .map(name => name.trim())
                .filter(name => name.length > 0)
                .join('\n');

            const visitorData = {
                college: collegeValue,
                studentName: document.getElementById('studentName').value,
                universityNumber: document.getElementById('universityNumber').value,
                numVisitors: document.getElementById('numVisitors').value,
                visitDate: visitDate,
                day: day,
                visitorNames: cleanedNames,
                status: 'submitted',
                userId: currentUser.id,
                userName: currentUser.name,
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            };

            await db.collection("visitors").add(visitorData);
            showToast('تم إرسال الطلب', 'success');
            this.reset();
            loadVisitors();
        });

        // ==========================================
        // البيانات والعرض (Data & Views)
        // ==========================================
        
        function formatDateValue(dateValue) {
            if (!dateValue) return '';
            if (typeof dateValue === 'string') return dateValue;
            if (typeof dateValue.toDate === 'function') return dateValue.toDate().toISOString().split('T')[0];
            if (dateValue instanceof Date) return dateValue.toISOString().split('T')[0];
            return '';
        }

        function loadVisitors() {
            if (visitorsUnsubscribe) {
                visitorsUnsubscribe();
                visitorsUnsubscribe = null;
            }

            let query = db.collection("visitors").orderBy("createdAt", "desc");
            const filterDate = document.getElementById('filterDate').value;

            if (currentUser.role === 'college') {
                query = query.where("college", "==", currentUser.college);
            }

            visitorsUnsubscribe = query.onSnapshot(snapshot => {
                allVisitors = [];
                snapshot.forEach(doc => {
                    const data = doc.data();
                    const visitDate = formatDateValue(data.visitDate);
                    allVisitors.push({id: doc.id, ...data, visitDate});
                });

                if (currentUser.role === 'gatekeeper' && filterDate) {
                    allVisitors = allVisitors.filter(v => v.visitDate === filterDate);
                }

                renderVisitorTable();
            }, error => {
                console.error('خطأ في تحميل الطلبات:', error);
                document.getElementById('visitorEmptyState').style.display = 'block';
                document.getElementById('visitorEmptyState').textContent = 'فشل تحميل الطلبات، تحقق من اتصال الإنترنت';
                showToast('فشل تحميل الطلبات', 'error');
            });
        }

        async function cleanupOldRequests() {
            const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000); // 12 ساعات مضت
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            const yesterdayStr = yesterday.toISOString().split('T')[0];

            // حذف الطلبات التي تاريخ الزيارة أقل من اليوم السابق أو مر عليها 12 ساعة
            const oldRequests = await db.collection("visitors").where("visitDate", "<", yesterdayStr).get();
            const batch = db.batch();
            oldRequests.forEach(doc => {
                batch.delete(doc.ref);
            });
            await batch.commit();
            console.log(`Deleted ${oldRequests.size} old requests`);
        }

        function loadAdminData() {
            // يستخدمها المدير
            db.collection("bookings").orderBy("createdAt", "desc").onSnapshot(snap => {
                allBookings = [];
                snap.forEach(doc => allBookings.push({id: doc.id, ...doc.data()}));
                renderAdminTable();
            });

            db.collection("emails").orderBy("createdAt", "desc").onSnapshot(snap => {
                allEmails = [];
                snap.forEach(doc => allEmails.push({id: doc.id, ...doc.data()}));
                renderEmailList();
            });
        }

        function renderVisitorTable() {
            const tbody = document.querySelector('#visitorTable tbody');
            tbody.innerHTML = '';
            if(allVisitors.length === 0) {
                document.getElementById('visitorEmptyState').style.display = 'block';
                return;
            }
            document.getElementById('visitorEmptyState').style.display = 'none';
            
            allVisitors.forEach(v => {
                const displayStatus = v.status === 'submitted' ? 'مُرسل' : v.status;
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${v.studentName}</td>
                    <td>${v.universityNumber}</td>
                    <td>${v.numVisitors}</td>
                    <td>${v.visitDate}</td>
                    <td>${v.day}</td>
                    <td style="white-space: pre-line;">${v.visitorNames}</td>
                    <td><span class="status-badge status-${v.status}">${displayStatus}</span></td>
                    <td></td>
                `;
                tbody.appendChild(tr);
            });
        }

        function renderEmailList() {
            const list = document.getElementById('emailList');
            list.innerHTML = '';
            const unread = allEmails.filter(e => !e.isRead).length;
            
            if(unread > 0) showToast(`لديك ${unread} رسالة جديدة`, 'info');

            allEmails.forEach(e => {
                const div = document.createElement('div');
                div.style.cssText = `padding:15px; border:1px solid #eee; margin-bottom:10px; border-radius:5px; background:${e.isRead?'white':'#e8f4fd'}; cursor:pointer;`;
                div.innerHTML = `
                    <strong>${e.subject}</strong><br>
                    <small>${e.sender} | ${new Date(e.createdAt?.seconds*1000).toLocaleTimeString()}</small>
                `;
                div.onclick = () => {
                    db.collection("emails").doc(e.id).update({isRead:true});
                    toggleAdminView('requests');
                };
                list.appendChild(div);
            });
        }

        // Edit Logic
        function openEdit(id, currentHall) {
            currentEditId = id;
            const sel = document.getElementById('newHallSelect');
            sel.innerHTML = '';
            Object.values(hallsData).forEach(h => {
                const opt = document.createElement('option');
                opt.value = h; opt.text = h;
                if(h === currentHall) opt.selected = true;
                sel.appendChild(opt);
            });
            document.getElementById('editModal').style.display = 'flex';
        }

        async function saveEdit() {
            const newHall = document.getElementById('newHallSelect').value;
            await db.collection("bookings").doc(currentEditId).update({hallName: newHall});
            document.getElementById('editModal').style.display = 'none';
            showToast('تم التعديل', 'success');
        }

        function toggleAdminView(view) {
            document.getElementById('adminInboxView');
            document.getElementById('adminRequestsView').classList.add('hidden');
            
            if (view === 'inbox') document.getElementById('adminInboxView').classList.remove('hidden');
            else document.getElementById('adminRequestsView').classList.remove('hidden');
        }

        function showToast(msg, type) {
            const t = document.createElement('div');
            t.className = 'toast';
            t.style.borderRightColor = type==='error'?'red':type==='success'?'green':'blue';
            t.innerHTML = `<i class="fas ${type==='success'?'fa-check':type==='error'?'fa-times':'fa-info'}"></i> ${msg}`;
            document.getElementById('toast-container').appendChild(t);
            setTimeout(() => t.remove(), 3000);
        }

        function clearFilterDate() {
            const filterDate = document.getElementById('filterDate');
            filterDate.value = '';
            loadVisitors();
        }

        function loadUsers() {
            db.collection("users").orderBy("createdAt", "desc").onSnapshot(snapshot => {
                const tbody = document.querySelector('#usersTable tbody');
                tbody.innerHTML = '';
                snapshot.forEach(doc => {
                    const u = doc.data();
                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td>${u.name}</td>
                        <td>${u.role}</td>
                        <td>${u.college ? colleges[u.college] : '-'}</td>
                        <td>
                            <button onclick="deleteUser('${doc.id}')" class="btn btn-danger" style="padding:5px;"><i class="fas fa-trash"></i></button>
                        </td>
                    `;
                    tbody.appendChild(tr);
                });
            });
        }

        function updateUserCollegeField() {
            const role = document.getElementById('userRole').value;
            const collegeField = document.getElementById('collegeField');
            collegeField.style.display = role === 'college' ? 'block' : 'none';
        }

        function showAddUserModal() {
            document.getElementById('addUserModal').style.display = 'flex';
            document.getElementById('userRole').value = 'college';
            updateUserCollegeField();
        }

        async function addUser() {
            const role = document.getElementById('userRole').value;
            const college = document.getElementById('userCollege').value;
            const username = document.getElementById('userUsername').value.trim();
            const password = document.getElementById('userPassword').value.trim();
            const name = document.getElementById('userName').value.trim();

            if (!username || !password || !name) {
                showToast('يرجى ملء جميع الحقول', 'error');
                return;
            }

            if (role === 'college' && !college) {
                showToast('يرجى اختيار الكلية', 'error');
                return;
            }

            try {
                await db.collection("users").add({
                    role,
                    college: role === 'college' ? college : '',
                    username,
                    password,
                    name,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp()
                });
                // مسح النموذج
                document.getElementById('userRole').value = 'college';
                document.getElementById('userCollege').value = '';
                document.getElementById('userUsername').value = '';
                document.getElementById('userPassword').value = '';
                document.getElementById('userName').value = '';
                document.getElementById('collegeField').style.display = 'block';
                document.getElementById('addUserModal').style.display = 'none';
                showToast('تم إضافة الحساب', 'success');
            } catch (error) {
                console.error('خطأ في إضافة الحساب:', error);
                showToast('خطأ في إضافة الحساب', 'error');
            }
        }

        async function deleteUser(id) {
            await db.collection("users").doc(id).delete();
            showToast('تم حذف الحساب', 'success');
        }

        document.getElementById('visitDate').min = new Date().toISOString().split("T")[0];
        document.getElementById('userRole').addEventListener('change', updateUserCollegeField);
        document.getElementById('filterDate').addEventListener('change', loadVisitors);
        checkSession(); // تحقق من الجلسة عند تحميل الصفحة