import { createRoot } from 'react-dom/client'
import App from '@/app/App'
import '@/index.css'
import { prepareApi } from '@/app/prepareApi'
import { useAuthStore } from '@/app/stores/authStore'

const startMock = async () => {
    // La condición permite que el build de producción descarte la API simulada
    if (import.meta.env.DEV) {
        const { worker } = await import('@/test/browser')
        await worker.start({ onUnhandledRequest: 'bypass' })
    }
}

const root = createRoot(document.getElementById('root')!)

prepareApi(import.meta.env, startMock).then(
    (isMock) => {
        useAuthStore.getState().initalize()
        root.render(
            <>
                <App />
                {isMock && (
                    <div className="fixed bottom-2 left-2 z-50 rounded bg-amber-300 px-2 py-1 text-xs font-medium text-black pointer-events-none">
                        API simulada
                    </div>
                )}
            </>
        )
    },
    (error) => {
        // Sin la API simulada, la app haría peticiones reales: mejor no abrirla
        console.error(error)
        root.render(<p>No se pudo iniciar la API simulada</p>)
    },
)
