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

export default apiClient;