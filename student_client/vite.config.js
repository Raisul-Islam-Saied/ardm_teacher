import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const teacherEditorSrc = path.resolve(__dirname, 'src/components/teacher')

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': teacherEditorSrc,
      '@api': path.resolve(teacherEditorSrc, 'api'),
      '@components': path.resolve(teacherEditorSrc, 'components'),
      '@constants': path.resolve(teacherEditorSrc, 'constants'),
      '@context': path.resolve(teacherEditorSrc, 'context'),
      '@data': path.resolve(teacherEditorSrc, 'data'),
      '@pages': teacherEditorSrc,
      '@utils': path.resolve(teacherEditorSrc, 'utils')
    }
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/lucide-react/')) return 'lucide-icons'
        }
      }
    }
  }
})
