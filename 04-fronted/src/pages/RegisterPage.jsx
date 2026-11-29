import { useState, useRef, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import apiClient from '../api/axios';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

function splitText(text) {
  return text.split('').map((char, i) => (
    <span key={i} className="gsap-char" style={{ display: 'inline-block', willChange: 'transform, opacity' }}>
      {char === ' ' ? '\u00A0' : char}
    </span>
  ));
}

function OrbitingDots() {
  const dots = useMemo(() => [
    { size: 10, cx: 50, cy: 50, r: 180, color: 'rgba(255,255,255,0.6)', dur: 12, delay: 0 },
    { size: 7,  cx: 50, cy: 50, r: 140, color: 'rgba(255,255,255,0.4)', dur: 9,  delay: 2 },
    { size: 14, cx: 50, cy: 50, r: 220, color: 'rgba(255,255,255,0.25)', dur: 15, delay: 1 },
    { size: 6,  cx: 50, cy: 50, r: 100, color: 'rgba(255,255,255,0.5)', dur: 7,  delay: 3 },
  ], []);

  return (
    <div className="orbit-container" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {dots.map((d, i) => (
        <div
          key={i}
          className="orbit-dot"
          data-orbit-r={d.r}
          data-orbit-dur={d.dur}
          data-orbit-delay={d.delay}
          style={{
            position: 'absolute',
            left: `${d.cx}%`,
            top: `${d.cy}%`,
            width: d.size,
            height: d.size,
            borderRadius: '50%',
            background: d.color,
            boxShadow: `0 0 ${d.size * 2}px ${d.color}`,
            transform: 'translate(-50%, -50%)',
          }}
        />
      ))}
      {/* connecting orbit rings */}
      {[120, 180, 240].map((r, i) => (
        <div
          key={`ring-${i}`}
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: r * 2,
            height: r * 2,
            borderRadius: '50%',
            border: '1px dashed rgba(255,255,255,0.12)',
            transform: 'translate(-50%, -50%)',
          }}
        />
      ))}
    </div>
  );
}

function RegisterPage() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { login } = useAuth();

  const containerRef = useRef(null);
  const brandRef = useRef(null);
  const formRef = useRef(null);
  const cardRef = useRef(null);

  useGSAP(() => {
    const brand = brandRef.current;
    const form = formRef.current;
    const card = cardRef.current;

    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

    // ---- BRAND SIDE ----
    tl.from(brand, { opacity: 0, xPercent: -30, duration: 0.8 }, 0);

    // Orbiting dots animation
    const dots = brand.querySelectorAll('.orbit-dot');
    dots.forEach(dot => {
      const r = parseFloat(dot.dataset.orbitR);
      const dur = parseFloat(dot.dataset.orbitDur);
      const delay = parseFloat(dot.dataset.orbitDelay);
      gsap.to(dot, {
        rotation: 360,
        duration: dur, repeat: -1, ease: 'none',
        transformOrigin: 'center center',
        delay,
      });
      gsap.to(dot, {
        x: () => Math.cos(0) * r,
        y: () => Math.sin(0) * r,
        duration: dur, repeat: -1, ease: 'none',
        delay,
      });
    });

    // Logo flip-in (different from login - 3D flip)
    const logo = brand.querySelector('.auth-brand-logo');
    tl.from(logo, {
      opacity: 0, rotationY: 360, rotationZ: -20, scale: 0.5,
      duration: 1.0, ease: 'expo.out',
    }, 0.2);

    // Title stagger (bouncier)
    const titleChars = brand.querySelectorAll('.auth-brand-title .gsap-char');
    tl.from(titleChars, {
      opacity: 0, y: 60, scale: 0.3, rotation: -20,
      stagger: 0.05, duration: 0.6, ease: 'back.out(2.5)',
    }, 0.4);

    tl.from(brand.querySelector('.auth-brand-sub'), {
      opacity: 0, letterSpacing: 20, duration: 0.7, ease: 'power2.out',
    }, 1.0);

    tl.from(brand.querySelector('.auth-brand-slogan'), {
      opacity: 0, y: 40, duration: 0.6, ease: 'power2.out',
    }, 1.2);

    const badges = brand.querySelectorAll('.auth-brand-badge');
    tl.from(badges, {
      opacity: 0, scale: 0, y: 50, rotation: 15,
      stagger: { amount: 0.5, from: 'center' },
      duration: 0.5, ease: 'back.out(2.2)',
    }, 1.4);

    // Gradient flow
    gsap.to(brand, {
      backgroundPosition: '-200% 0%',
      duration: 15, repeat: -1, ease: 'none',
    });

    // ---- FORM SIDE ----
    tl.from(form, { opacity: 0, xPercent: 30, duration: 0.8 }, 0);

    // Card pop-in
    tl.from(card, {
      opacity: 0, y: 100, scale: 0.85, rotation: -5,
      duration: 1.0, ease: 'back.out(1.6)',
    }, 0.25);

    const cardTitleChars = card.querySelectorAll('h1 .gsap-char');
    tl.from(cardTitleChars, {
      opacity: 0, y: 40, rotationZ: -15,
      stagger: 0.035, duration: 0.55, ease: 'back.out(1.8)',
    }, 0.8);

    tl.from(card.querySelector('.auth-subtitle'), {
      opacity: 0, y: 20, duration: 0.4,
    }, 1.1);

    const fields = card.querySelectorAll('.field-block');
    tl.from(fields, {
      opacity: 0, x: -30, duration: 0.5,
      stagger: 0.12, ease: 'power2.out',
    }, 1.2);

    const btn = card.querySelector('.btn-primary');
    if (btn) {
      tl.from(btn, {
        opacity: 0, scale: 0, duration: 0.6, ease: 'back.out(2)',
      }, 1.7);

      // Button shimmer sweep
      gsap.to(btn, {
        keyframes: [
          { backgroundPosition: '200% 0' },
          { backgroundPosition: '-200% 0' },
          { backgroundPosition: '200% 0' },
        ],
        duration: 3, repeat: -1, ease: 'none',
      });
    }

    tl.from(card.querySelector('.auth-redirect'), {
      opacity: 0, duration: 0.5,
    }, 1.9);

  }, { scope: containerRef });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const response = await apiClient.post('/users/register', { username, email, password });
      const { token } = response.data;
      if (token) {
        login(token, { username, email });
        navigate('/');
      } else {
        navigate('/login');
      }
    } catch (err) {
      const msg = err.response?.data?.msg || err.response?.data?.message || '注册失败，请稍后再试';
      setError(msg.replace('User already exists', '该邮箱已被注册'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrapper auth-page" ref={containerRef}>
      <div
        className="auth-brand"
        ref={brandRef}
        style={{
          backgroundSize: '200% 200%',
          backgroundImage: 'linear-gradient(135deg, #667eea 0%, #764ba2 50%, #f093fb 100%)',
        }}
      >
        <OrbitingDots />
        <div className="auth-brand-inner">
          <img src="/logo.png" alt="费曼宇宙" className="auth-brand-logo" />
          <h1 className="auth-brand-title">{splitText('费曼宇宙')}</h1>
          <div className="auth-brand-sub">FEYNMAN · UNIVERSE</div>
          <p className="auth-brand-slogan">
            用自己的话讲一遍，才能真正理解它。<br/>
            费曼学习法 × AI 教练，让每一个知识点都属于你。
          </p>
          <div className="auth-brand-features">
            <span className="auth-brand-badge">✍️ 笔记管理</span>
            <span className="auth-brand-badge">🎤 AI 复述</span>
            <span className="auth-brand-badge">📝 智能出题</span>
            <span className="auth-brand-badge">🕸️ 知识图谱</span>
          </div>
        </div>
      </div>

      <div className="auth-form-side" ref={formRef}>
        <div className="auth-card" ref={cardRef}>
          <h1>{splitText('加入费曼宇宙 🌟')}</h1>
          <p className="auth-subtitle">创建账号，开始用自己的话复述世界</p>

          {error && <div className="auth-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="field-block">
              <label className="field-label">用户名</label>
              <input className="paper-input" type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="你的昵称" required />
            </div>
            <div className="field-block">
              <label className="field-label">邮箱</label>
              <input className="paper-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
            </div>
            <div className="field-block">
              <label className="field-label">密码</label>
              <input className="paper-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="至少 6 位" required minLength={6} />
            </div>
            <div className="auth-actions">
              <button className="btn-primary" type="submit" disabled={loading}>
                {loading ? '注册中...' : '注 册'}
              </button>
            </div>
          </form>

          <p className="auth-redirect">
            已有账号？ <Link to="/login">去登录 →</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
export default RegisterPage;
