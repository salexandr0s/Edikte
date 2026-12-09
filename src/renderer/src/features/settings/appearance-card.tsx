import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { ThemeSettingSchema } from '@shared/domain'
import { Card } from '../../components/ui/card'
import { RadioGroup } from '../../components/ui/radio-group'
import { useApp } from '../../lib/app-context'
import { SaveStatus, useSettingsSaver } from './settings-saver'

/** System, light or dark as option cards. Main applies the choice to the whole app. */
export function AppearanceCard() {
  const { t } = useTranslation()
  const { settings } = useApp()
  const saver = useSettingsSaver()
  const helpId = useId()
  return (
    <Card title={t('settings.appearance.title')} actions={<SaveStatus saver={saver} />}>
      <div className="flex flex-col gap-3">
        <RadioGroup
          label={t('settings.appearance.title')}
          hideLabel
          variant="cards"
          aria-describedby={helpId}
          options={ThemeSettingSchema.options.map((option) => ({
            value: option,
            label: t(`settings.appearance.${option}`),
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
