import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { ThemeSettingSchema } from '@shared/domain'
import { Card } from '../../components/ui/card'
import { SunIcon } from '../../components/ui/icons'
import { RadioGroup } from '../../components/ui/radio-group'
import { cx } from '../../lib/cx'
import { useApp } from '../../lib/app-context'
import { SaveStatus, useSettingsSaver } from './settings-saver'

/** System, light or dark as option cards. Main applies the choice to the whole app. */
export function AppearanceCard() {
  const { t } = useTranslation()
  const { settings } = useApp()
  const saver = useSettingsSaver()
  const helpId = useId()
  return (
    <Card
      icon={<SunIcon />}
      title={t('settings.appearance.title')}
      actions={<SaveStatus saver={saver} />}
    >
      <div className="flex flex-col gap-3">
        <RadioGroup
          label={t('settings.appearance.title')}
          hideLabel
          variant="tiles"
          aria-describedby={helpId}
          options={ThemeSettingSchema.options.map((option) => ({
            value: option,
            label: t(`settings.appearance.${option}`),
            preview: (
              <span className="relative block h-24 overflow-hidden rounded-sm border border-border">
                {option !== 'dark' && <ThemeSample dark={false} />}
                {option !== 'light' && <ThemeSample dark split={option === 'system'} />}
              </span>
            ),
          }))}
          value={saver.pending?.theme ?? settings.theme}
          disabled={saver.saving}
          onValueChange={(theme) => void saver.save({ theme })}
        />
        <p id={helpId} className="text-xs text-fg-muted">
          {t('settings.appearance.help')}
        </p>
      </div>
    </Card>
  )
}

/** A small listings window. System shows the same window in both palettes. */
function ThemeSample({ dark, split = false }: { dark: boolean; split?: boolean }) {
  const panel = dark ? 'bg-neutral-900' : 'bg-white'
  const accent = dark ? 'bg-blue-300' : 'bg-blue-700'
  return (
    <span
      className={cx(
        'absolute inset-0 flex flex-col gap-2',
        dark ? 'bg-neutral-1000 text-neutral-300' : 'bg-neutral-100 text-neutral-700',
        split && '[clip-path:inset(0_0_0_50%)]',
      )}
    >
      <span className={cx('flex h-4 items-center gap-2 px-2', panel)}>
        <span className={cx('size-2 rounded-xs', accent)} />
        <span className="h-1 w-1/5 rounded-full bg-current" />
        <span className={cx('ml-auto h-1 w-1/6 rounded-full', accent)} />
      </span>
      <span className="mx-3 flex items-center justify-between">
        <span className="h-1.5 w-1/4 rounded-full bg-current" />
        <span className={cx('h-2 w-1/5 rounded-xs', accent)} />
      </span>
      <span className={cx('mx-3 flex flex-1 flex-col justify-evenly rounded-t-sm', panel)}>
        {[1, 2, 3].map((row) => (
          <span key={row} className="flex items-center gap-2 px-2">
            <span className={cx('size-2 rounded-xs', dark ? 'bg-blue-900' : 'bg-blue-100')} />
            <span
              className={cx(
                'h-1 rounded-full bg-current opacity-65',
                row === 2 ? 'w-2/5' : 'w-1/3',
              )}
            />
            <span className={cx('ml-auto h-1 w-1/5 rounded-full', accent)} />
          </span>
        ))}
      </span>
    </span>
  )
}
