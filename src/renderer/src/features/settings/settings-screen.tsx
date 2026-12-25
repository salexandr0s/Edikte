import { useMemo } from 'react'
import { SectionIndex } from '../../components/ui/section-index'
import { useTranslation } from 'react-i18next'
import {
  CheckCircleIcon,
  GlobeIcon,
  InfoIcon,
  RefreshIcon,
  SparklesIcon,
  SunIcon,
} from '../../components/ui/icons'
import { Page, PageHeader } from '../../components/ui/page'
import { AboutCard } from './about-card'
import { AppearanceCard } from './appearance-card'
import { ConsentCard } from './consent-card'
import { DataSyncCard } from './data-sync-card'
import { LanguageCard } from './language-card'
import { ProvidersCard } from './providers/providers-card'

const SECTIONS = [
  { id: 'sync', label: 'settings.data.title', icon: RefreshIcon, content: DataSyncCard },
  { id: 'language', label: 'language.label', icon: GlobeIcon, content: LanguageCard },
  {
    id: 'appearance',
    label: 'settings.appearance.title',
    icon: SunIcon,
    content: AppearanceCard,
  },
  { id: 'providers', label: 'providers.title', icon: SparklesIcon, content: ProvidersCard },
  { id: 'consent', label: 'settings.consent.title', icon: CheckCircleIcon, content: ConsentCard },
  { id: 'about', label: 'settings.about.title', icon: InfoIcon, content: AboutCard },
] as const

export function SettingsScreen() {
  const { t } = useTranslation()
  const links = useMemo(
    () =>
      SECTIONS.map(({ id, label, icon: Icon }) => ({
        id: `settings-${id}`,
        label: t(label),
        icon: <Icon />,
      })),
    [t],
  )
  return (
    <Page width="form">
      <PageHeader title={t('settings.title')} />
      <div className="grid items-start gap-6 md:grid-cols-[auto_minmax(0,1fr)] lg:gap-8">
        <SectionIndex
          label={t('settings.title')}
          sections={links}
          className="rounded-lg border border-border bg-surface p-3 shadow-xs md:top-6 md:max-h-[calc(100dvh-8rem)] md:w-60 md:overflow-y-auto lg:w-64"
        />
        <div className="flex min-w-0 flex-col gap-5">
          {SECTIONS.map(({ id, content: Section }) => (
            <div key={id} id={`settings-${id}`} tabIndex={-1} className="scroll-mt-6 rounded-lg">
              <Section />
            </div>
          ))}
        </div>
      </div>
    </Page>
  )
}
