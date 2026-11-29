import { useState, useRef, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import apiClient from '../api/axios';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

function splitText(text, className = '') {
  return text.split('').map((char, i) => (
    <span key={i} className={`gsap-char ${className}`} style={{ display: 'inline-block', willChange: 'transform, opacity' }}>
      {char === ' ' ? '\u00A0' : char}
    </span>
  ));
}

function FloatingShapes() {
  const shapes = useMemo(() => [
    { size: 80,  left: '8%',  top: '12%', bg: 'rgba(255,255,255,0.18)', delay: 0,    dur: 6,  y: 30,  r: 15 },
    { size: 50,  left: '78%', top: '18%', bg: 'rgba(255,255,255,0.12)', delay: 0.5,  dur: 5,  y: -25, r: -20 },
    { size: 120, left: '5%',  top: '65%', bg: 'rgba(255,255,255,0.10)', delay: 1.2,  dur: 8,  y: 40,  r: 10 },
    { size: 40,  left: '85%', top: '60%', bg: 'rgba(255,255,255,0.15)', delay: 0.8,  dur: 4.5, y: -35, r: 25 },
    { size: 30,  left: '45%', top: '85%', bg: 'rgba(255,255,255,0.20)', delay: 1.5,  dur: 5.5, y: 20,  r: -15 },
    { size: 60,  left: '65%', top: '40%', bg: 'rgba(255,255,255,0.08)', delay: 0.3,  dur: 7,  y: -45, r: 30 },
  ], []);

  return (
    <>
      {shapes.map((s, i) => (
        <div
          key={i}
          className="floating-shape"
          style={{
            position: 'absolute',
            left: s.left,
            top: s.top,
            width: s.size,
            height: s.size,
            borderRadius: i % 2 === 0 ? '50%' : '30% 70% 70% 30% / 30% 30% 70% 70%',
            background: s.bg,
            backdropFilter: 'blur(4px)',
            border: '1px solid rgba(255,255,255,0.25)',
            pointerEvents: 'none',
          }}
          data-float-y={s.y}
          data-float-r={s.r}
          data-float-delay={s.delay}
          data-float-dur={s.dur}
        />
      ))}
    </>
  );
}

function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const containerRef = useRef(null);
  const brandRef = useRef(null);
  const formRef = useRef(null);
  const cardRef = useRef(null);

  useGSAP(() => {
    const brand = brandRef.current;
    const form = formRef.current;
    const card = cardRef.current;

    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

    // ---- BRAND SIDE ENTRANCE ----
    tl.from(brand, { opacity: 0, xPercent: -30, duration: 0.8 }, 0);

    // Floating shapes continuous animation
    const shapes = brand.querySelectorAll('.floating-shape');
    shapes.forEach(shape => {
      const y = parseFloat(shape.dataset.floatY);
      const r = parseFloat(shape.dataset.floatR);
      const delay = parseFloat(shape.dataset.floatDelay);
      const dur = parseFloat(shape.dataset.floatDur);
      gsap.to(shape, {
        y, rotation: r,
        duration: dur, ease: 'sine.inOut',
        repeat: -1, yoyo: true,
        delay: delay + 0.3,
      });
    });

    // Logo elastic pop-in
    const logo = brand.querySelector('.auth-brand-logo');
    tl.from(logo, { scale: 0, rotation: -180, duration: 0.9, ease: 'back.out(2.2)' }, 0.2);

    // Title: char by char reveal
    const titleChars = brand.querySelectorAll('.auth-brand-title .gsap-char');
    tl.from(titleChars, {
      opacity: 0, y: 50, rotationX: -90,
      stagger: 0.04, duration: 0.7, ease: 'back.out(1.7)',
    }, 0.5);

    // Sub title
    tl.from(brand.querySelector('.auth-brand-sub'), {
      opacity: 0, y: 20, letterSpacing: 12,
      duration: 0.7, ease: 'power2.out',
    }, 0.9);

    // Slogan
    tl.from(brand.querySelector('.auth-brand-slogan'), {
      opacity: 0, y: 30, duration: 0.6, ease: 'power2.out',
    }, 1.1);

    // Feature badges stagger pop-in
    const badges = brand.querySelectorAll('.auth-brand-badge');
    tl.from(badges, {
      opacity: 0, scale: 0, y: 40, rotation: -10,
      stagger: 0.08, duration: 0.5, ease: 'back.out(2)',
    }, 1.3);

    // Gradient wave shimmer on brand bg
    gsap.to(brand, {
      backgroundPosition: '200% 0%',
      duration: 12, repeat: -1, ease: 'none',
    });

    // ---- FORM SIDE ENTRANCE ----
    tl.from(form, { opacity: 0, xPercent: 30, duration: 0.8 }, 0);

    // Card slide up with rotation bounce
    tl.from(card, {
      opacity: 0, y: 80, scale: 0.9, rotation: 3,
      duration: 0.9, ease: 'back.out(1.8)',
    }, 0.3);

    // Card title chars
    const cardTitleChars = card.querySelectorAll('h1 .gsap-char');
    tl.from(cardTitleChars, {
      opacity: 0, y: 30, rotationX: -90,
      stagger: 0.03, duration: 0.5, ease: 'back.out(1.5)',
    }, 0.8);

    // Form fields stagger
    const fields = card.querySelectorAll('.field-block');
    tl.from(fields, {
      opacity: 0, y: 25, duration: 0.5,
      stagger: 0.1, ease: 'power2.out',
    }, 1.0);

    // Submit button glow pulse (continuous)
    const btn = card.querySelector('.btn-primary');
    if (btn) {
      gsap.from(btn, {
        opacity: 0, y: 20, scale: 0.9,
        duration: 0.6, ease: 'back.out(1.5)',
      });
      gsap.to(btn, {
        boxShadow: '0 0 0 0 rgba(255, 107, 107, 0.5)',
        duration: 1.6, repeat: -1, ease: 'sine.inOut',
        keyframes: [
          { boxShadow: '0 0 0 0 rgba(255, 107, 107, 0.5)' },
          { boxShadow: '0 0 25px 4px rgba(255, 107, 107, 0.2)' },
          { boxShadow: '0 0 0 0 rgba(255, 107, 107, 0.5)' },
        ],
      });
    }

    // Redirect link
    tl.from(card.querySelector('.auth-redirect'), {
      opacity: 0, duration: 0.5, ease: 'power2.out',
    }, 1.5);

  }, { scope: containerRef });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const response = await apiClient.post('/users/login', { email, password });
      const { token, username, email: userEmail } = response.data;
      login(token, { username, email: userEmail });
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.msg || err.response?.data?.message || '登录失败，请检查邮箱和密码');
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
          backgroundImage: 'linear-gradient(135deg, #ff6b6b 0%, #a78bfa 50%, #f472b6 100%)',
        }}
      >
        <FloatingShapes />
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
          <h1>{splitText('欢迎回来 ✨')}</h1>
          <p className="auth-subtitle">登录继续你的费曼学习之旅</p>

          {error && <div className="auth-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="field-block">
              <label className="field-label">邮箱</label>
              <input className="paper-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
            </div>
            <div className="field-block">
              <label className="field-label">密码</label>
              <input className="paper-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required />
            </div>
            <div className="auth-actions">
              <button className="btn-primary" type="submit" disabled={loading}>
                {loading ? '登录中...' : '登 录'}
              </button>
            </div>
          </form>

          <p className="auth-redirect">
            还没有账号？ <Link to="/register">立即注册 →</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
export default LoginPage;
