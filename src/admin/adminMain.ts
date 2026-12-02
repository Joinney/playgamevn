import './admin.css';
import { AdminDashboard } from './AdminDashboard';
import { AdminService } from './AdminService';

const root = document.getElementById('admin-root') as HTMLElement;
const service = new AdminService();

function navigate(path: '/admin' | '/admin/dashboard'): void {
  if (window.location.pathname !== path) {
    window.history.replaceState({}, '', path);
  }
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderLogin(errorMsg = ''): void {
  navigate('/admin');

  root.innerHTML = `
    <div class="admin-login-wrap">
      <div class="admin-login-card">
        <div class="admin-brand">
          <div class="admin-brand-icon">🛡️</div>
          <div>
            <h1>Đăng Nhập Quản Trị</h1>
            <p>Sanctuary Cove Fishing 3D · Chỉ dành cho tài khoản role Admin</p>
          </div>
        </div>

        ${errorMsg ? `<div class="admin-alert error">${escHtml(errorMsg)}</div>` : ''}

        <form id="admin-login-form">
          <div class="admin-field">
            <label for="adm-email">Email tài khoản Admin</label>
            <input id="adm-email" type="email" class="admin-input" required autocomplete="username" placeholder="admin@example.com" />
          </div>
          <div class="admin-field">
            <label for="adm-pass">Mật khẩu</label>
            <input id="adm-pass" type="password" class="admin-input" required autocomplete="current-password" placeholder="••••••••" />
          </div>
          <button type="submit" class="admin-btn admin-btn-primary" id="adm-submit" style="width:100%;margin-top:4px;">
            🔐 Đăng nhập vào /admin/dashboard
          </button>
        </form>

        <div class="admin-security-note">
          <span>🍪 Phiên lưu bằng Cookie (SameSite=Strict · Path=/admin)</span>
          <a href="/">← Về Game</a>
        </div>
      </div>
    </div>
  `;

  const form = root.querySelector<HTMLFormElement>('#admin-login-form')!;
  const emailInput = root.querySelector<HTMLInputElement>('#adm-email')!;
  const passInput = root.querySelector<HTMLInputElement>('#adm-pass')!;
  const submitBtn = root.querySelector<HTMLButtonElement>('#adm-submit')!;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submitBtn.disabled = true;
    submitBtn.textContent = 'Đang xác thực quyền Admin...';

    const res = await service.login(emailInput.value, passInput.value);
    if (!res.ok) {
      renderLogin(res.error || 'Đăng nhập thất bại.');
      return;
    }

    await openDashboard();
  });
}

async function openDashboard(): Promise<void> {
  // Double-check role === 'admin' before rendering /admin/dashboard
  if (!service.identity || service.identity.profile.role !== 'admin') {
    await service.logout();
    renderLogin('⛔ Bạn cần đăng nhập bằng tài khoản có role = "admin" để vào /admin/dashboard.');
    return;
  }

  navigate('/admin/dashboard');
  const dashboard = new AdminDashboard(root, service, () => {
    renderLogin('Đã đăng xuất phiên Admin và xóa sạch Cookie bảo mật.');
  });
  await dashboard.mount();
}

async function bootstrap(): Promise<void> {
  root.innerHTML = `
    <div class="admin-login-wrap">
      <div style="color:#94a3b8;font-size:14px;font-weight:600;">🔐 Đang kiểm tra Cookie & quyền Admin...</div>
    </div>
  `;

  if (!service.isConfigured()) {
    renderLogin('Chưa cấu hình VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY.');
    return;
  }

  const check = await service.verifySession();
  if (check.ok) {
    await openDashboard();
  } else {
    const wantedDashboard = window.location.pathname.startsWith('/admin/dashboard');
    renderLogin(
      check.error ||
        (wantedDashboard
          ? '🔒 Vui lòng đăng nhập tài khoản có quyền Admin để truy cập /admin/dashboard.'
          : '')
    );
  }
}

window.addEventListener('popstate', () => {
  void bootstrap();
});

void bootstrap();
