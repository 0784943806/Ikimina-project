import axios from 'axios';
import i18next from '../i18n/index.js';

export const TOKEN_KEY = 'ibimina_token';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  timeout: 30000
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    if (status === 401 && localStorage.getItem(TOKEN_KEY)) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event('ibimina:unauthorized'));
    }
    const timedOut = error.code === 'ECONNABORTED';
    const code = error.response?.data?.error?.code || (timedOut ? 'TIMEOUT' : 'REQUEST_FAILED');
    const serverMessage = error.response?.data?.error?.message;
    const message = i18next.exists(`errors.${code}`)
      ? i18next.t(`errors.${code}`)
      : serverMessage || (timedOut ? i18next.t('errors.TIMEOUT') : i18next.t('errors.REQUEST_FAILED'));
    return Promise.reject({
      message,
      code,
      details: error.response?.data?.error?.details,
      status,
      original: error
    });
  }
);

export function apiData(promise) {
  return promise.then((response) => response.data.data);
}

export default api;
