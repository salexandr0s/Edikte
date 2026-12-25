import { useTranslation } from 'react-i18next'
import type { InsolvencyContact, InsolvencyFacts } from '@shared/domain'
import { BuildingsIcon } from '../../components/ui/icons'
import { Card } from '../../components/ui/card'
import { Fact, FactList } from './fact-list'

const CONTACT_FIELDS = ['name', 'address', 'phone', 'fax', 'email'] as const

/**
 * Contacts and text from the notice: the administrator beside the deputy, the
 * description below. Published links remain plain text.
 */
export function InsolvencyCard({ facts }: { facts: InsolvencyFacts }) {
  const { t } = useTranslation()
  const paired = facts.deputy !== null
  return (
    <Card icon={<BuildingsIcon />} title={t('detail.insolvency.title')}>
      <div className="flex flex-col gap-6 [&>*+*]:border-t [&>*+*]:border-border [&>*+*]:pt-6">
        <div
          className={paired ? 'grid gap-6 min-[960px]:grid-cols-2 min-[960px]:gap-10' : undefined}
        >
          <Contact role="administrator" contact={facts.administrator} alone={!paired} />
          {facts.deputy !== null && <Contact role="deputy" contact={facts.deputy} alone={false} />}
        </div>
        {(facts.description !== null || facts.link !== null) && (
          <FactList columns={1}>
            {facts.description !== null && (
              <Fact label={t('detail.insolvency.description')} lang="de">
                <span className="block max-w-3xl whitespace-pre-wrap">{facts.description}</span>
              </Fact>
            )}
            {facts.link !== null && (
              <Fact label={t('detail.insolvency.link')}>
                <span className="break-all select-text">{facts.link}</span>
              </Fact>
            )}
          </FactList>
        )}
      </div>
    </Card>
  )
}

interface ContactProps {
  role: 'administrator' | 'deputy'
  contact: InsolvencyContact | null
  /** The only contact on the card, so its fields run across the full width. */
  alone: boolean
}

function Contact({ role, contact, alone }: ContactProps) {
  const { t } = useTranslation()
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h3 className="text-sm font-medium">{t(`detail.insolvency.${role}`)}</h3>
      {contact === null ? (
        <p className="text-sm text-fg-muted">{t('common.notStated')}</p>
      ) : (
        <FactList columns={alone ? 3 : 2} wideColumns={alone ? 5 : 3}>
          {CONTACT_FIELDS.map((field) => {
            const value = contact[field]
            if (value === null) return null
            return (
              <Fact key={field} label={t(`detail.insolvency.${field}`)} lang="de">
                <span className="whitespace-pre-wrap">{value}</span>
              </Fact>
            )
          })}
        </FactList>
      )}
    </section>
  )
}
