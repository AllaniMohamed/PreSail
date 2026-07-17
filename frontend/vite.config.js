import { defineConfig } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] })
  ],
  server: {
    host: true,
    allowedHosts: [
	"amyodcy0cpf6.share.zrok.io",
    ],
    proxy: {
      '/api': 'http://127.0.0.1:5000',
    },
  },
})
