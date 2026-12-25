import { Checkup } from '@/components/site/checkup'

export const metadata = {
    title: 'Trader check-up',
    description: 'Add your broker’s trade file and see what your trading habits cost you in rupees. It runs in your browser; your trades are never uploaded.',
}

export default function CheckupPage() {
    return <Checkup />
}
