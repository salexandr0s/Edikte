import { useTranslation } from 'react-i18next'
import { ListIcon } from '../../components/ui/icons'
import { Card } from '../../components/ui/card'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../../components/ui/collapsible'
import { cx } from '../../lib/cx'
import { Fact, FactList, isLongFact } from './fact-list'

/** A value that needs a row of its own, such as the remarks. */
const FULL_ROW = 120

/**
 * Every label and value of the edict page as published, folded by default.
 * Folded, the card is its title row with the button that opens it.
 */
export function EdictLabelsCard({ labels }: { labels: Readonly<Record<string, string>> }) {
  const { t } = useTranslation()
  return (
    <Collapsible>
      {/* The space under the title belongs to the folded part, so the folded card has none. */}
      <Card
        icon={<ListIcon />}
        title={t('detail.labels.title')}
        actions={<CollapsibleTrigger>{t('detail.labels.show')}</CollapsibleTrigger>}
        className="[&>header]:mb-0 [&>header]:items-center"
      >
        <CollapsibleContent>
          <FactList columns={3} wideColumns={4} className="pt-5">
            {Object.entries(labels).map(([label, value]) => (
              <Fact
                key={label}
                label={<span lang="de">{label}</span>}
                lang="de"
                className={cx(
                  value.length > FULL_ROW ? 'col-span-full' : isLongFact(value) && 'col-span-2',
                )}
              >
                {value}
              </Fact>
            ))}
          </FactList>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  )
}
