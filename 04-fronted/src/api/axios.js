import axios from 'axios';

const apiClient = axios.create({
    baseURL: 'http://localhost:3000/api',
})

apiClient.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('token');
        if (token) {
            config.headers['Authorization'] = `Bearer ${token}`; // 将token添加到请求头
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);

    }
);

// 响应拦截器：token 无效/过期（401）时，清除登录状态并跳转登录页，
// 避免出现“界面显示已登录但接口一直失败”的尴尬状态。
apiClient.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response && error.response.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            const path = window.location.pathname;
            if (!path.startsWith('/login') && !path.startsWith('/register')) {
                window.location.href = '/login';
            }
        }
        return Promise.reject(error);
    }
);

export default apiClient;