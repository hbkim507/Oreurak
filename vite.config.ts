import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Kakao 등록 도메인(http://localhost:5173)과 어긋나지 않도록 포트 고정.
    // 5173이 사용 중이면 다른 포트로 밀리는 대신 즉시 에러를 내서 원인을 드러낸다.
    port: 5173,
    strictPort: true,
  },
})
