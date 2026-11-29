import { Link, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useRef } from 'react';
import apiClient from '../api/axios';

function Layout() {
    const { token, user, logout, updateUser } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const fileInputRef = useRef(null);

    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    const navItems = [
        { to: '/', icon: '📚', label: '我的笔记' },
        { to: '/agent', icon: '🤖', label: 'AI 助手' },
        { to: '/graph', icon: '🕸️', label: '知识图谱' },
        { to: '/3d-world', icon: '🌌', label: '3D 视界' },
    ];

    const isActive = (path) => {
        if (path === '/') return location.pathname === '/';
        return location.pathname.startsWith(path);
    };

    const handleAvatarClick = () => {
        fileInputRef.current?.click();
    };

    const handleAvatarChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            alert('请选择图片文件');
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            alert('图片太大，请小于 2MB');
            return;
        }

        const reader = new FileReader();
        reader.onload = async (ev) => {
            try {
                const avatarData = ev.target.result;
                console.log('[Avatar] Sending', avatarData.length, 'bytes');
                const res = await apiClient.put('/users/avatar', { avatar: avatarData });
                console.log('[Avatar] Success:', res.data);
                updateUser({ avatar: res.data.avatar });
            } catch (err) {
                console.error('[Avatar] Upload failed:', err);
                console.error('[Avatar] Response:', err.response);
                const msg = err.response?.data?.msg || err.message || '上传失败';
                alert('头像上传失败: ' + msg);
            }
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    };

    if (!token) {
        return <Outlet />;
    }

    return (
        <div className="app-layout">
            <aside className="sidebar">
                <div className="sidebar-paper"></div>
                <div className="sidebar-inner">
                    <div className="logo-block">
                        <div className="logo-title">
                            <img src="/logo.png" alt="logo" className="logo-img" />
                            <span>费曼宇宙</span>
                        </div>
                        <div className="logo-sub">FEYNMAN · UNIVERSE</div>
                    </div>

                    <nav className="nav-list">
                        {navItems.map(item => (
                            <Link
                                key={item.to}
                                to={item.to}
                                className={`nav-item ${isActive(item.to) ? 'active' : ''}`}
                            >
                                <span className="nav-icon">{item.icon}</span>
                                <span>{item.label}</span>
                            </Link>
                        ))}
                    </nav>
                </div>

                <div className="sidebar-footer">
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={handleAvatarChange}
                    />
                    <div className="user-card">
                        <div className="user-row">
                            <div className="avatar-block" onClick={handleAvatarClick} title="点击更换头像">
                                {user?.avatar ? (
                                    <img src={user.avatar} alt="avatar" className="avatar-img" />
                                ) : (
                                    (user?.username || 'U').charAt(0).toUpperCase()
                                )}
                                <div className="avatar-edit-hint">📷</div>
                            </div>
                            <div className="user-info">
                                <div className="user-name">{user?.username || user?.email || '用户'}</div>
                                <div className="user-email">{user?.email || ''}</div>
                            </div>
                        </div>
                        <button className="btn-logout" onClick={handleLogout}>
                            退出登录
                        </button>
                    </div>
                </div>
            </aside>

            <main className="main-area">
                <Outlet />
            </main>
        </div>
    );
}
export default Layout;

