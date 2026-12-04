import { SaveState } from '../types';
import { MultiplayerClient } from './MultiplayerClient';
import { LeaderboardEntry, SupabaseService } from './SupabaseService';

/**
 * Glassmorphic Account, Profile, Avatar Upload & Leaderboard Modal (`src/net/AccountModal.ts`).
 * Allows players to sign in/register with Supabase, change display name & upload a custom avatar,
 * auto-sync their wardrobe/boat/fish journal to the cloud, and view the live Top 10 leaderboard!
 */
export class AccountModal {
  public readonly overlay: HTMLDivElement;
  private card: HTMLDivElement;
  private open = false;
  private authMode: 'login' | 'register' = 'login';
  private statusMsg = '';
  private statusIsError = false;
  private leaderboard: LeaderboardEntry[] = [];
  private busy = false;

  constructor(
    private supabase: SupabaseService,
    private mpClient: MultiplayerClient,
    private getSaveState: () => SaveState,
    private onProfileUpdated: () => void
  ) {
    this.overlay = document.createElement('div');
    this.overlay.style.cssText =
      'position:fixed;inset:0;z-index:960;display:none;align-items:center;justify-content:center;background:rgba(9,14,22,0.62);backdrop-filter:blur(6px);font-family:system-ui,-apple-system,Segoe UI,sans-serif;padding:16px;';

    this.card = document.createElement('div');
    this.card.style.cssText =
      'width:100%;max-width:420px;max-height:88vh;overflow-y:auto;border-radius:18px;background:rgba(16,24,38,0.94);border:1px solid rgba(255,255,255,0.2);box-shadow:0 20px 50px rgba(0,0,0,0.5);color:#f8fafc;padding:18px 20px;display:flex;flex-direction:column;gap:14px;';

    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });

    this.overlay.appendChild(this.card);
    document.body.appendChild(this.overlay);
  }

  public isOpen(): boolean {
    return this.open;
  }

  public toggle(force?: boolean): void {
    const next = force !== undefined ? force : !this.open;
    if (next) this.show();
    else this.close();
  }

  public show(): void {
    this.open = true;
    this.statusMsg = '';
    this.overlay.style.display = 'flex';
    this.render();
    if (this.supabase.isConfigured()) {
      void this.supabase.fetchLeaderboard(10).then((rows) => {
        this.leaderboard = rows;
        if (this.open) this.render();
      });
    }
  }

  public close(): void {
    this.open = false;
    this.overlay.style.display = 'none';
  }

  private render(): void {
    const user = this.supabase.user;
    const configured = this.supabase.isConfigured();
    const avatarUrl = this.supabase.getAvatarUrl();
    const save = this.getSaveState();
    const discovered = Object.values(save.records).filter((r) => r.count > 0).length;

    this.card.innerHTML = '';

    // Header
    const header = document.createElement('div');
    header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;';
    const title = document.createElement('h3');
    title.textContent = user ? '👤 Hồ Sơ Người Dùng (Cloud)' : '👤 Tài Khoản & Lưu Trữ';
    title.style.cssText = 'margin:0;font-size:17px;font-weight:700;';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.style.cssText =
      'background:rgba(255,255,255,0.1);border:none;color:#e2e8f0;width:30px;height:30px;border-radius:999px;cursor:pointer;font-size:14px;';
    closeBtn.addEventListener('click', () => this.close());
    header.append(title, closeBtn);
    this.card.appendChild(header);

    // Profile Avatar + Name Editor (works both in Guest mode and Signed-in Cloud mode!)
    const profileBox = document.createElement('div');
    profileBox.style.cssText =
      'display:flex;align-items:center;gap:14px;padding:12px;border-radius:14px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);';

    const avatarWrap = document.createElement('div');
    avatarWrap.style.cssText = 'position:relative;flex-shrink:0;';

    const avatarImg = document.createElement('div');
    avatarImg.style.cssText =
      'width:64px;height:64px;border-radius:999px;border:2px solid #38bdf8;background:#1e293b;display:flex;align-items:center;justify-content:center;overflow:hidden;font-size:26px;cursor:pointer;';
    if (avatarUrl) {
      const img = document.createElement('img');
      img.src = avatarUrl;
      img.alt = 'Avatar';
      img.style.cssText = 'width:100%;height:100%;object-fit:cover;';
      avatarImg.appendChild(img);
    } else {
      avatarImg.textContent = '🎣';
    }

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      this.busy = true;
      this.statusMsg = 'Đang xử lý & tải ảnh đại diện...';
      this.statusIsError = false;
      this.render();
      const res = await this.supabase.uploadAvatar(file);
      this.busy = false;
      this.statusMsg = res.message;
      this.statusIsError = !res.ok;
      this.onProfileUpdated();
      this.render();
    });

    const camBadge = document.createElement('button');
    camBadge.type = 'button';
    camBadge.textContent = '📷';
    camBadge.title = 'Chọn ảnh đại diện từ máy';
    camBadge.style.cssText =
      'position:absolute;right:-4px;bottom:-4px;width:26px;height:26px;border-radius:999px;border:2px solid #0f172a;background:#0ea5e9;color:#fff;font-size:12px;cursor:pointer;display:flex;align-items:center;justify-content:center;';
    const triggerFile = () => fileInput.click();
    avatarImg.addEventListener('click', triggerFile);
    camBadge.addEventListener('click', triggerFile);
    avatarWrap.append(avatarImg, camBadge, fileInput);

    const nameCol = document.createElement('div');
    nameCol.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;';

    const nameForm = document.createElement('form');
    nameForm.style.cssText = 'display:flex;gap:6px;';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 20;
    nameInput.value = this.mpClient.playerName;
    nameInput.placeholder = 'Tên hiển thị...';
    nameInput.style.cssText =
      'flex:1;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(255,255,255,0.22);background:rgba(15,23,42,0.8);color:#fff;font-size:13px;outline:none;';
    const saveNameBtn = document.createElement('button');
    saveNameBtn.type = 'submit';
    saveNameBtn.textContent = 'Lưu tên';
    saveNameBtn.style.cssText =
      'padding:6px 10px;border-radius:8px;border:none;background:#0ea5e9;color:#fff;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;';
    nameForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = nameInput.value.trim();
      if (!val) return;
      this.mpClient.setPlayerName(val);
      await this.supabase.updateDisplayName(val);
      this.statusMsg = 'Đã cập nhật tên hiển thị!';
      this.statusIsError = false;
      this.onProfileUpdated();
      this.render();
    });
    nameForm.append(nameInput, saveNameBtn);

    const statsLine = document.createElement('div');
    statsLine.style.cssText = 'font-size:11.5px;color:#94a3b8;';
    statsLine.textContent = `🐟 ${save.totalCaught} cá đã câu · 📖 ${discovered}/36 loài · 👕 Tự động lưu đồ`;

    nameCol.append(nameForm, statsLine);
    profileBox.append(avatarWrap, nameCol);
    this.card.appendChild(profileBox);

    // Status banner
    if (this.statusMsg) {
      const msgEl = document.createElement('div');
      msgEl.style.cssText = `padding:8px 11px;border-radius:10px;font-size:12px;background:${
        this.statusIsError ? 'rgba(239,68,68,0.18)' : 'rgba(34,197,94,0.16)'
      };border:1px solid ${
        this.statusIsError ? 'rgba(239,68,68,0.45)' : 'rgba(34,197,94,0.4)'
      };color:${this.statusIsError ? '#fecaca' : '#bbf7d0'};`;
      msgEl.textContent = this.statusMsg;
      this.card.appendChild(msgEl);
    }

    // Auth / Cloud Section
    if (!configured) {
      const warn = document.createElement('div');
      warn.style.cssText =
        'padding:10px 12px;border-radius:12px;background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.38);color:#fde68a;font-size:12px;line-height:1.45;';
      warn.innerHTML =
        '<strong>Chưa gắn khóa Supabase:</strong> Thêm <code>VITE_SUPABASE_URL</code> và <code>VITE_SUPABASE_ANON_KEY</code> vào <code>.env.local</code> (và Vercel) rồi chạy <code>supabase/schema.sql</code> để bật Đăng nhập & Lưu đám mây.';
      this.card.appendChild(warn);
    } else if (!user) {
      const tabRow = document.createElement('div');
      tabRow.style.cssText = 'display:flex;gap:6px;';
      const makeTab = (mode: 'login' | 'register', label: string) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        const active = this.authMode === mode;
        b.style.cssText = `flex:1;padding:7px;border-radius:10px;border:1px solid ${
          active ? '#38bdf8' : 'rgba(255,255,255,0.16)'
        };background:${active ? 'rgba(14,165,233,0.28)' : 'rgba(255,255,255,0.05)'};color:#fff;font-size:13px;font-weight:600;cursor:pointer;`;
        b.addEventListener('click', () => {
          this.authMode = mode;
          this.statusMsg = '';
          this.render();
        });
        return b;
      };
      tabRow.append(makeTab('login', 'Đăng nhập'), makeTab('register', 'Đăng ký mới'));
      this.card.appendChild(tabRow);

      const authForm = document.createElement('form');
      authForm.style.cssText = 'display:flex;flex-direction:column;gap:8px;';

      const inputCss =
        'padding:8px 11px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:rgba(15,23,42,0.85);color:#fff;font-size:13px;outline:none;';

      const emailInput = document.createElement('input');
      emailInput.type = 'email';
      emailInput.required = true;
      emailInput.placeholder = 'Email của bạn...';
      emailInput.style.cssText = inputCss;

      const passInput = document.createElement('input');
      passInput.type = 'password';
      passInput.required = true;
      passInput.minLength = 6;
      passInput.placeholder = 'Mật khẩu (tối thiểu 6 ký tự)...';
      passInput.style.cssText = inputCss;

      const regNameInput = document.createElement('input');
      regNameInput.type = 'text';
      regNameInput.maxLength = 20;
      regNameInput.value = this.mpClient.playerName;
      regNameInput.placeholder = 'Tên nhân vật trong game...';
      regNameInput.style.cssText = inputCss;

      const submitBtn = document.createElement('button');
      submitBtn.type = 'submit';
      submitBtn.disabled = this.busy;
      submitBtn.textContent =
        this.authMode === 'login' ? '🔓 Đăng nhập & Tải đồ đã lưu' : '✨ Tạo tài khoản & Lưu ngay';
      submitBtn.style.cssText =
        'padding:9px 14px;border-radius:10px;border:none;background:linear-gradient(135deg,#0ea5e9,#2563eb);color:#fff;font-size:13px;font-weight:700;cursor:pointer;';

      authForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (this.busy) return;
        this.busy = true;
        this.statusMsg = 'Đang kết nối Supabase...';
        this.statusIsError = false;
        this.render();

        const res =
          this.authMode === 'login'
            ? await this.supabase.signIn(
                emailInput.value,
                passInput.value,
                this.mpClient.playerName,
                this.getSaveState()
              )
            : await this.supabase.signUp(
                emailInput.value,
                passInput.value,
                regNameInput.value || this.mpClient.playerName,
                this.getSaveState()
              );

        this.busy = false;
        this.statusMsg = res.message;
        this.statusIsError = !res.ok;
        this.onProfileUpdated();
        if (res.ok && this.supabase.user) {
          this.leaderboard = await this.supabase.fetchLeaderboard(10);
        }
        this.render();
      });

      if (this.authMode === 'register') authForm.appendChild(regNameInput);
      authForm.append(emailInput, passInput, submitBtn);
      this.card.appendChild(authForm);
    } else {
      const signedRow = document.createElement('div');
      signedRow.style.cssText =
        'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;border-radius:12px;background:rgba(34,197,94,0.12);border:1px solid rgba(34,197,94,0.35);font-size:12px;';
      const info = document.createElement('div');
      info.innerHTML = `<div style="font-weight:700;color:#86efac;">☁️ Đang đồng bộ Supabase</div><div style="color:#cbd5e1;font-size:11px;">${user.email ?? ''}</div>`;
      const logoutBtn = document.createElement('button');
      logoutBtn.type = 'button';
      logoutBtn.textContent = 'Đăng xuất';
      logoutBtn.style.cssText =
        'padding:5px 10px;border-radius:8px;border:1px solid rgba(248,113,113,0.45);background:rgba(239,68,68,0.18);color:#fecaca;font-size:12px;font-weight:600;cursor:pointer;';
      logoutBtn.addEventListener('click', async () => {
        await this.supabase.signOut();
        this.statusMsg = 'Đã đăng xuất tài khoản.';
        this.statusIsError = false;
        this.onProfileUpdated();
        this.render();
      });
      signedRow.append(info, logoutBtn);
      this.card.appendChild(signedRow);
    }

    // Live Top 10 Leaderboard from Supabase
    if (configured && this.leaderboard.length > 0) {
      const lbWrap = document.createElement('div');
      lbWrap.style.cssText =
        'display:flex;flex-direction:column;gap:6px;padding-top:4px;border-top:1px solid rgba(255,255,255,0.1);';
      const lbTitle = document.createElement('div');
      lbTitle.textContent = '🏆 Bảng Xếp Hạng Người Dùng';
      lbTitle.style.cssText = 'font-size:13px;font-weight:700;color:#fde68a;';
      lbWrap.appendChild(lbTitle);

      this.leaderboard.forEach((row, idx) => {
        const item = document.createElement('div');
        item.style.cssText =
          'display:flex;align-items:center;justify-content:space-between;padding:5px 8px;border-radius:8px;background:rgba(255,255,255,0.04);font-size:12px;';
        const left = document.createElement('div');
        left.style.cssText = 'display:flex;align-items:center;gap:8px;min-width:0;';

        const rank = document.createElement('span');
        rank.textContent = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
        rank.style.cssText = 'width:22px;font-weight:700;color:#94a3b8;';

        const miniAv = document.createElement('div');
        miniAv.style.cssText =
          'width:22px;height:22px;border-radius:999px;background:#1e293b;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:11px;flex-shrink:0;';
        if (row.avatar_url) {
          const im = document.createElement('img');
          im.src = row.avatar_url;
          im.style.cssText = 'width:100%;height:100%;object-fit:cover;';
          miniAv.appendChild(im);
        } else {
          miniAv.textContent = '🎣';
        }

        const nm = document.createElement('span');
        nm.textContent = row.display_name;
        nm.style.cssText = 'font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';

        const count = document.createElement('span');
        count.textContent = `${row.total_caught} cá`;
        count.style.cssText = 'font-weight:700;color:#7dd3fc;white-space:nowrap;';

        left.append(rank, miniAv, nm);
        item.append(left, count);
        lbWrap.appendChild(item);
      });

      this.card.appendChild(lbWrap);
    }
  }
}
