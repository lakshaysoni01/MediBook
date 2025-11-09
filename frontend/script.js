const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));
const navTo = (path) => window.location.href = path;
const API_BASE = 'http://localhost:3000/api'; // Backend URL

function getToken() { return localStorage.getItem('token'); }
function setToken(token) { localStorage.setItem('token', token); }
function clearToken() { localStorage.removeItem('token'); }

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s]));
}

(function setupAuth() {
  const sendOtpBtn = $('#sendOtpBtn');
  const verifyOtpBtn = $('#verifyOtpBtn');
  const signupBtn = $('#signupBtn');
  const loginForm = $('#loginForm');

  // SEND OTP 
  if (sendOtpBtn) {
    sendOtpBtn.addEventListener('click', async () => {
      const name = ($('#signupName')?.value || '').trim();
      const contact = ($('#signupContact')?.value || '').trim();
      const email = ($('#signupEmail')?.value || '').trim();

      if (!name || !contact || !email) {
        alert('Please fill name, contact and email before sending OTP.');
        return;
      }
      try {
        const res = await fetch(`${API_BASE}/send-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, contact }),
        });
        const data = await res.json();
        if (res.ok) alert(data.message);
        else alert(data.error || 'Error sending OTP');
      } catch (err) {
        alert('Network error. Try again.');
      }
    });
  }

  // VERIFY OTP
  if (verifyOtpBtn) {
    verifyOtpBtn.addEventListener('click', async () => {
      const entered = ($('#otpInput')?.value || '').trim();
      try {
        const res = await fetch(`${API_BASE}/verify-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ otp: entered }),
        });
        const data = await res.json();
        if (res.ok) alert(data.message);
        else alert(data.error || 'OTP verification failed');
      } catch (err) {
        alert('Network error. Try again.');
      }
    });
  }

  // SIGNUP
  if (signupBtn) {
    signupBtn.addEventListener('click', async () => {
      const name = ($('#signupName')?.value || '').trim();
      const contact = ($('#signupContact')?.value || '').trim();
      const email = ($('#signupEmail')?.value || '').trim();
      const pass = ($('#signupPass')?.value || '');
      const role = ($('#signupRole')?.value || 'user');

      if (!name || !contact || !email || !pass) {
        alert('Please fill all fields.');
        return;
      }

      try {
        const res = await fetch(`${API_BASE}/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, contact, email, password: pass, role }),
        });
        const data = await res.json();
        if (res.ok) {
          alert(data.message);
          navTo('index.html');
        } else {
          alert(data.error || 'Signup failed');
        }
      } catch (err) {
        alert('Network error. Try again.');
      }
    });
  }

  // LOGIN
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = ($('#loginId')?.value || '').trim();
      const pass = ($('#loginPass')?.value || '');

      if (!id || !pass) {
        alert('Please enter credentials.');
        return;
      }

      try {
        const res = await fetch(`${API_BASE}/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, password: pass }),
        });
        const data = await res.json();
        if (res.ok) {
          setToken(data.token);
          localStorage.setItem('currentUser', JSON.stringify(data.user)); // Store basic user info
          if (data.user.role === 'doctor') navTo('doctor-dashboard.html');
          else navTo('home.html');
        } else {
          alert(data.error || 'Login failed');
        }
      } catch (err) {
        alert('Network error. Try again.');
      }
    });
  }

  // LOGOUT
  const handleLogout = () => {
    clearToken();
    localStorage.removeItem('currentUser');
    navTo('index.html');
  };
  ['#logoutBtn', '#logoutBtn2', '#logoutBtn3'].forEach(sel => {
    const el = $(sel);
    if (el) el.addEventListener('click', handleLogout);
  });
})();

(function setupHome() {
  const carousel = $('#doctorCarousel');
  if (!carousel) return; 

  fetch(`${API_BASE}/doctors`)
    .then(res => res.json())
    .then(doctors => {
      carousel.innerHTML = '';
      doctors.forEach(d => {
        const card = document.createElement('div');
        card.className = 'doc-card';
        card.innerHTML = `
          <img src="${d.img}" alt="${escapeHtml(d.name)}">
          <div class="doc-meta">
            <h4>${escapeHtml(d.name)}</h4>
            <p>${escapeHtml(d.spec)}</p>
            <div class="row between center">
              <button class="btn book-btn" data-id="${d._id}">Book Appointment</button>
              <small class="small-muted">Available</small>
            </div>
          </div>
        `;
        carousel.appendChild(card);
      });

      let scrollPos = 0;
      const step = 280;
      const interval = setInterval(() => {
        if (carousel.scrollWidth <= carousel.clientWidth) return;
        scrollPos += step;
        if (scrollPos > carousel.scrollWidth - carousel.clientWidth) scrollPos = 0;
        carousel.scrollTo({ left: scrollPos, behavior: 'smooth' });
      }, 3000);
    })
    .catch(err => alert('Error loading doctors.'));

  // Booking modal
  let selectedDoc = null;
  const bookModal = $('#bookModal');
  const closeModal = $('#closeModal');
  const cancelBook = $('#cancelBook');
  const confirmBook = $('#confirmBook');

  // Delegated click for book buttons
  carousel.addEventListener('click', (e) => {
    const btn = e.target.closest('.book-btn');
    if (!btn) return;
    selectedDoc = btn.dataset.id;
    $('#modalDocName').textContent = 'Book Appointment';
    // reset modal fields
    $('#appointDate').value = '';
    $('#appointTime').value = '';
    $('#appointReason').value = '';
    bookModal.setAttribute('aria-hidden', 'false');
  });

  // Close handlers
  if (closeModal) closeModal.addEventListener('click', () => bookModal.setAttribute('aria-hidden', 'true'));
  if (cancelBook) cancelBook.addEventListener('click', () => bookModal.setAttribute('aria-hidden', 'true'));

  // Confirm booking
  if (confirmBook) confirmBook.addEventListener('click', async () => {
    const date = ($('#appointDate')?.value || '').trim();
    const time = ($('#appointTime')?.value || '').trim();
    const reason = ($('#appointReason')?.value || '').trim();

    if (!date || !time || !reason) {
      alert('Please fill date, time and reason.');
      return;
    }

    const token = getToken();
    if (!token) { alert('Please login to book an appointment.'); navTo('index.html'); return; }

    try {
      const res = await fetch(`${API_BASE}/appointments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ doctorId: selectedDoc, date, time, reason }),
      });
      const data = await res.json();
      if (res.ok) {
        alert(data.message);
        bookModal.setAttribute('aria-hidden', 'true');
      } else {
        alert(data.error || 'Booking failed');
      }
    } catch (err) {
      alert('Network error. Try again.');
    }
  });
})();

(function setupUserDashboard() {
  const upcomingList = $('#upcomingList');
  const pastList = $('#pastList');
  if (!upcomingList && !pastList) return;

  const token = getToken();
  if (!token) { alert('Please login'); navTo('index.html'); return; }

  fetch(`${API_BASE}/appointments/user`, {
    headers: { 'Authorization': `Bearer ${token}` },
  })
    .then(res => res.json())
    .then(appts => {
      const now = new Date();
      const upcoming = appts.filter(a => new Date(`${a.date}T${a.time}`) >= now)
        .sort((a, b) => new Date(`${a.date}T${a.time}`) - new Date(`${b.date}T${b.time}`));
      const past = appts.filter(a => new Date(`${a.date}T${a.time}`) < now)
        .sort((a, b) => new Date(`${b.date}T${b.time}`) - new Date(`${a.date}T${a.time}`));

      const render = (container, items, emptyText = 'No items') => {
        if (!container) return;
        container.innerHTML = items.length ? items.map(it => `
          <div class="list-item">
            <strong>${escapeHtml(it.doctorName)}</strong>
            <div class="small-muted">${it.date} ${it.time}</div>
            <div>Reason: ${escapeHtml(it.reason)}</div>
          </div>
        `).join('') : `<div class="small-muted">${emptyText}</div>`;
      };

      render(upcomingList, upcoming, 'No upcoming appointments');
      render(pastList, past, 'No past appointments');
    })
    .catch(err => alert('Error loading appointments.'));
})();

(function setupDoctorDashboard() {
  const container = $('#doctorUpcoming');
  if (!container) return;

  const token = getToken();
  if (!token) { alert('Please login as a doctor'); navTo('index.html'); return; }

  fetch(`${API_BASE}/appointments/doctor`, {
    headers: { 'Authorization': `Bearer ${token}` },
  })
    .then(res => res.json())
    .then(appts => {
      const upcoming = appts.sort((a, b) => new Date(`${a.date}T${a.time}`) - new Date(`${b.date}T${b.time}`));
      container.innerHTML = upcoming.length ? upcoming.map(it => `
        <div class="list-item">
          <strong>${escapeHtml(it.userName)}</strong>
          <div class="small-muted">${escapeHtml(it.userContact)} • ${it.date} ${it.time}</div>
          <div>Reason: ${escapeHtml(it.reason)}</div>
        </div>
      `).join('') : `<div class="small-muted">No upcoming appointments</div>`;
    })
    .catch(err => alert('Error loading appointments.'));
})();

(function autoRedirectIfNotLoggedIn() {
  const path = window.location.pathname.split('/').pop();
  const publicPages = ['', 'index.html', 'signup.html'];
  if (publicPages.includes(path)) return;

  const token = getToken();
  if (!token) navTo('index.html');
})();