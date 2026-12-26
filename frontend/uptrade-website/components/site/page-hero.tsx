import { HeroVideo } from './hero-video'

// The site's shared pieces: one pill button, one page width, one section title size
export const PILL = 'inline-block rounded-full px-7 py-3.5 text-center text-base font-semibold'
export const YELLOW = `${PILL} bg-yellow text-ink hover:bg-paper`
export const BLACK = `${PILL} bg-ink text-paper hover:bg-paper hover:text-ink`
export const GHOST = `${PILL} border border-paper/40 text-paper hover:border-paper hover:bg-paper/10`
export const WIDE = 'mx-auto w-full max-w-[1280px] px-5 md:px-8'
export const TITLE = 'font-display text-[40px] leading-[1.04] md:text-[56px]'
/** The homepage's section titles: as heavy as the logo */
export const BIG = 'text-[clamp(50px,8vw,124px)] font-extrabold leading-[0.92] tracking-[-0.05em]'
export const LINK = 'text-paper underline underline-offset-4 hover:text-yellow'

/** Two-line title: the first line in the section's colour */
export function Title({ a, b, tone = '' }: { a: string; b: string; tone?: string }) {
    return <h2 className={TITLE}><span className={`block ${tone}`}>{a}</span> <span className="block">{b}</span></h2>
}

const HEIGHT = {
    full: 'landscape:min-h-[max(600px,54vw)] landscape:h-[88svh]',
    half: 'landscape:min-h-[clamp(460px,42vw,720px)]',
}

/**
 * Top of a page: a title and a looping video. On a wide screen the video fills the section, with the title
 * on its empty left half (or above it, when centred). On an upright screen the video sits under the text.
 */
export function PageHero({ video, title, center = false, size = 'full', children }: { video: string; title: React.ReactNode; center?: boolean; size?: keyof typeof HEIGHT; children?: React.ReactNode }) {
    return (
        <section className={`relative flex flex-col overflow-hidden ${HEIGHT[size]} ${center ? '' : 'landscape:justify-center'}`}>
            <div className={`${WIDE} relative z-[1] pt-10 md:pt-14 ${center ? 'text-center' : 'landscape:pb-14'}`}>
                <div className={center ? 'mx-auto max-w-[1100px]' : 'landscape:max-w-[47%]'}>
                    <h1 className={`text-balance font-display ${center ? 'text-[clamp(46px,6.6vw,104px)] leading-[0.98]' : 'text-[clamp(46px,5.4vw,88px)] leading-none'}`}>{title}</h1>
                    {children}
                </div>
            </div>
            <div className="portrait:relative portrait:mx-auto portrait:mb-14 portrait:mt-6 portrait:aspect-[900/820] portrait:w-full portrait:max-w-[680px] landscape:absolute landscape:inset-0">
                <HeroVideo name={video} first button="landscape:bottom-6 landscape:right-6 portrait:-bottom-12 portrait:right-3" />
            </div>
        </section>
    )
}

/** Short band for pages where the work starts straight away */
export function PageBand({ title, children, aside }: { title: React.ReactNode; children?: React.ReactNode; aside?: React.ReactNode }) {
    return (
        <section className="relative overflow-hidden">
            <HeroVideo name="quiet" first />
            <div className={`${WIDE} relative pb-28 pt-10 md:pb-32 md:pt-14`}>
                <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
                    <div className="max-w-2xl">
                        <h1 className="text-balance font-display text-[44px] leading-none md:text-[64px]">{title}</h1>
                        {children}
                    </div>
                    {aside}
                </div>
            </div>
        </section>
    )
}
