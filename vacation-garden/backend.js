/* 데이터 계층: 실제 모드(Supabase)와 체험 모드(localStorage)를 같은 인터페이스로 제공 */

// ---------- 날짜 유틸 (한국 시간 기준, 'YYYY-MM-DD' 문자열) ----------
function todayStr() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
}
function parseDay(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function addDays(s, n) {
  const d = parseDay(s);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function weekdayOf(s) { return parseDay(s).getUTCDay(); }
const WD = ['일', '월', '화', '수', '목', '금', '토'];
function dayLabel(s) {
  const [, m, d] = s.split('-').map(Number);
  return `${m}/${d}(${WD[weekdayOf(s)]})`;
}
function classDaysOf(settings) {
  const out = [];
  if (!settings) return out;
  for (let d = settings.start_date, i = 0; d <= settings.end_date && i < 120; d = addDays(d, 1), i++) {
    if (settings.days.includes(weekdayOf(d))) out.push(d);
  }
  return out;
}

function randomCode(n = 6) {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const a = new Uint32Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, x => chars[x % chars.length]).join('');
}

function blobToDataUrl(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
}

// ---------- 체험 모드 ----------
class DemoBackend {
  constructor() {
    this.mode = 'demo';
    this.key = 'sg_demo_v1';
    this.db = this._load();
  }
  _load() {
    try {
      const raw = localStorage.getItem(this.key);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    return this._seed();
  }
  _save() {
    try { localStorage.setItem(this.key, JSON.stringify(this.db)); }
    catch (e) { throw new Error('체험 모드 저장 공간이 가득 찼어요. (실제 모드에서는 문제없어요)'); }
  }
  _seed() {
    const today = todayStr();
    const start = addDays(today, -17);
    const names = ['지우', '서연', '민준', '하윤', '도현', '수아', '예준', '아린'];
    const plants = ['sunflower', 'tomato', 'strawberry', 'cherry', 'sunflower', 'tomato', 'cherry', 'strawberry'];
    const db = {
      teacher: { id: 't1', email: 'teacher@demo', pw: '1234', name: '선생님' },
      settings: { start_date: start, end_date: addDays(start, 59), days: [1, 2, 3, 4, 5] },
      profiles: names.map((n, i) => ({ id: 's' + (i + 1), name: n, role: 'student', code: 'demo' + String(i + 1).padStart(2, '0') })),
      gardens: {},
      subs: [],
      session: null,
    };
    const photo = (i, day, k) => {
      const hue = (i * 47 + k * 31) % 360;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="640"><rect width="480" height="640" fill="#f7f3e8"/><rect x="30" y="40" width="420" height="560" fill="#fffdf5" stroke="hsl(${hue},40%,70%)" stroke-width="6"/>` +
        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(r => `<rect x="60" y="${90 + r * 46}" width="${200 + ((r * 53 + i * 17) % 180)}" height="10" fill="hsl(${hue},30%,75%)"/>`).join('') +
        `<text x="60" y="76" font-size="28" fill="hsl(${hue},45%,35%)" font-family="sans-serif">${day.slice(5)} 교재</text></svg>`;
      return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
    };
    const days = classDaysOf(db.settings).filter(d => d <= today);
    db.profiles.forEach((p, i) => {
      db.gardens[p.id] = { plant: plants[i], hidden: [] };
      days.forEach((d, di) => {
        const r = (i * 7 + di * 13) % 10;
        if (d === today && r > 5) return;
        if (r === 3 && d !== today) {
          if (di % 2) {  // 일부는 나중에 보충
            db.subs.push({ id: `d${i}_${di}_m`, student_id: p.id, day: d, submitted_on: today, path: photo(i, d, 9), comment: null, stamp: null, seen: false, created_at: Date.now() });
          }
          return;
        }
        const n = r === 7 ? 2 : 1;
        for (let k = 0; k < n; k++) {
          db.subs.push({ id: `d${i}_${di}_${k}`, student_id: p.id, day: d, submitted_on: d, path: photo(i, d, k), comment: di === 2 && i === 0 ? '글씨가 또박또박 좋아요!' : null, stamp: di === 2 && i === 0 ? '⭐' : null, seen: di < days.length - 2, created_at: Date.now() });
        }
      });
    });
    localStorage.setItem(this.key, JSON.stringify(db));
    return db;
  }
  resetDemo() { localStorage.removeItem(this.key); this.db = this._seed(); }

  async init() { return this.db.session || null; }
  async loginStudent(code) {
    const c = code.trim().toLowerCase();
    const p = this.db.profiles.find(x => x.code === c);
    if (!p) throw new Error('코드를 다시 확인해 주세요.');
    this.db.session = { id: p.id, name: p.name, role: 'student' };
    this._save();
    return this.db.session;
  }
  async loginTeacher(email, pw) {
    const t = this.db.teacher;
    if (email.trim() !== t.email || pw !== t.pw) throw new Error('이메일 또는 비밀번호가 맞지 않아요.');
    this.db.session = { id: t.id, name: t.name, role: 'teacher' };
    this._save();
    return this.db.session;
  }
  async logout() { this.db.session = null; this._save(); }

  async getSettings() { return { ...this.db.settings }; }
  async saveSettings(s) { this.db.settings = { ...s }; this._save(); }

  async listStudents() { return this.db.profiles.map(p => ({ ...p })); }
  async createStudent(name, code) {
    code = code.trim().toLowerCase();
    if (this.db.profiles.some(p => p.code === code)) throw new Error('이미 쓰고 있는 코드예요.');
    const p = { id: 's' + Date.now(), name, role: 'student', code };
    this.db.profiles.push(p);
    this._save();
    return p;
  }
  async deleteStudent(id) {
    this.db.profiles = this.db.profiles.filter(p => p.id !== id);
    this.db.subs = this.db.subs.filter(s => s.student_id !== id);
    delete this.db.gardens[id];
    this._save();
  }

  async getGarden(id) { return this.db.gardens[id] ? { ...this.db.gardens[id] } : null; }
  async saveGarden(id, g) { this.db.gardens[id] = { plant: g.plant, hidden: g.hidden || [] }; this._save(); }
  async listGardens() { return JSON.parse(JSON.stringify(this.db.gardens)); }

  async listSubmissions(studentId) {
    return this.db.subs.filter(s => !studentId || s.student_id === studentId).map(s => ({ ...s }));
  }
  async addSubmission(studentId, day, blob) {
    const url = await blobToDataUrl(blob);
    const sub = { id: 'u' + Date.now() + Math.random().toString(36).slice(2, 6), student_id: studentId, day, submitted_on: todayStr(), path: url, comment: null, stamp: null, seen: false, created_at: Date.now() };
    this.db.subs.push(sub);
    this._save();
    return sub;
  }
  async deleteSubmission(sub) {
    this.db.subs = this.db.subs.filter(s => s.id !== sub.id);
    this._save();
  }
  async reviewSubmission(id, patch) {
    const s = this.db.subs.find(x => x.id === id);
    if (s) Object.assign(s, patch);
    this._save();
  }
  async photoUrls(paths) {
    const m = {};
    paths.forEach(p => { m[p] = p; });
    return m;
  }
}

// ---------- 실제 모드 (Supabase) ----------
class SupabaseBackend {
  constructor(cfg) {
    this.mode = 'live';
    this.cfg = cfg;
    this.sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  }
  _email(code) { return `ssinygarden.${code}@${this.cfg.STUDENT_EMAIL_DOMAIN || 'gmail.com'}`; }
  _pw(code) { return `sg-${code}-garden`; }
  async _me(userId) {
    const { data } = await this.sb.from('profiles').select('id,name,role').eq('id', userId).maybeSingle();
    if (!data) { await this.sb.auth.signOut(); return null; }
    return data;
  }
  async init() {
    const { data } = await this.sb.auth.getSession();
    if (!data.session) return null;
    return this._me(data.session.user.id);
  }
  async loginStudent(code) {
    const c = code.trim().toLowerCase();
    const { data, error } = await this.sb.auth.signInWithPassword({ email: this._email(c), password: this._pw(c) });
    if (error) throw new Error('코드를 다시 확인해 주세요.');
    const me = await this._me(data.user.id);
    if (!me) throw new Error('등록되지 않은 코드예요. 선생님께 문의해 주세요.');
    return me;
  }
  async loginTeacher(email, pw) {
    const { data, error } = await this.sb.auth.signInWithPassword({ email: email.trim(), password: pw });
    if (error) throw new Error('이메일 또는 비밀번호가 맞지 않아요.');
    const me = await this._me(data.user.id);
    if (!me || me.role !== 'teacher') { await this.sb.auth.signOut(); throw new Error('선생님 계정이 아니에요.'); }
    return me;
  }
  async logout() { await this.sb.auth.signOut(); }

  async getSettings() {
    const { data, error } = await this.sb.from('settings').select('*').eq('id', 1).single();
    if (error) throw error;
    return data;
  }
  async saveSettings(s) {
    const { error } = await this.sb.from('settings').update({ start_date: s.start_date, end_date: s.end_date, days: s.days }).eq('id', 1);
    if (error) throw error;
  }

  async listStudents() {
    const { data, error } = await this.sb.from('profiles').select('id,name,role,code').eq('role', 'student').order('created_at');
    if (error) throw error;
    return data;
  }
  async createStudent(name, code) {
    code = code.trim().toLowerCase();
    const tmp = window.supabase.createClient(this.cfg.SUPABASE_URL, this.cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'sg-tmp-' + Date.now() },
    });
    const { data, error } = await tmp.auth.signUp({ email: this._email(code), password: this._pw(code) });
    if (error) throw new Error(/registered|exists/i.test(error.message) ? '이미 쓰고 있는 코드예요.' : error.message);
    if (!data.user) throw new Error('계정을 만들지 못했어요.');
    const p = { id: data.user.id, name, role: 'student', code };
    const { error: e2 } = await this.sb.from('profiles').insert(p);
    if (e2) throw new Error('프로필 저장 실패: ' + e2.message);
    return p;
  }
  async deleteStudent(id) {
    const { data: files } = await this.sb.storage.from('photos').list(id, { limit: 1000 });
    for (const f of (files || [])) {
      const { data: inner } = await this.sb.storage.from('photos').list(`${id}/${f.name}`, { limit: 1000 });
      const paths = (inner || []).map(x => `${id}/${f.name}/${x.name}`);
      if (paths.length) await this.sb.storage.from('photos').remove(paths);
    }
    const { error } = await this.sb.rpc('delete_student', { uid: id });
    if (error) throw error;
  }

  async getGarden(id) {
    const { data } = await this.sb.from('gardens').select('plant,hidden').eq('student_id', id).maybeSingle();
    return data || null;
  }
  async saveGarden(id, g) {
    const { error } = await this.sb.from('gardens').upsert({ student_id: id, plant: g.plant, hidden: g.hidden || [] });
    if (error) throw error;
  }
  async listGardens() {
    const { data, error } = await this.sb.from('gardens').select('student_id,plant,hidden');
    if (error) throw error;
    const m = {};
    data.forEach(g => { m[g.student_id] = { plant: g.plant, hidden: g.hidden }; });
    return m;
  }

  async listSubmissions(studentId) {
    const all = [];
    for (let from = 0; ; from += 1000) {
      let q = this.sb.from('submissions').select('*').order('created_at').range(from, from + 999);
      if (studentId) q = q.eq('student_id', studentId);
      const { data, error } = await q;
      if (error) throw error;
      all.push(...data);
      if (data.length < 1000) break;
    }
    return all;
  }
  async addSubmission(studentId, day, blob) {
    const path = `${studentId}/${day}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    const up = await this.sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
    if (up.error) throw new Error('사진 업로드 실패: ' + up.error.message);
    const { data, error } = await this.sb.from('submissions').insert({ student_id: studentId, day, path }).select().single();
    if (error) {
      await this.sb.storage.from('photos').remove([path]);
      throw new Error('인증 저장 실패: ' + error.message);
    }
    return data;
  }
  async deleteSubmission(sub) {
    await this.sb.storage.from('photos').remove([sub.path]);
    const { error } = await this.sb.from('submissions').delete().eq('id', sub.id);
    if (error) throw error;
  }
  async reviewSubmission(id, patch) {
    const { error } = await this.sb.from('submissions').update(patch).eq('id', id);
    if (error) throw error;
  }
  async photoUrls(paths) {
    const m = {};
    if (!paths.length) return m;
    const { data, error } = await this.sb.storage.from('photos').createSignedUrls(paths, 3600);
    if (error) throw error;
    data.forEach(x => { if (x.signedUrl) m[x.path] = x.signedUrl; });
    return m;
  }
}

function createBackend() {
  const cfg = window.GARDEN_CONFIG || {};
  if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase) return new SupabaseBackend(cfg);
  return new DemoBackend();
}
