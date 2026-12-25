import Markdown from 'react-markdown'
import readme from '../README.md?raw'

export function Help() {
  const content = readme.match(/^## Bedienung\r?\n([\s\S]*?)^## Development\s*$/m)?.[1]
  if (!content) {
    return <p role="alert">Die Hilfe konnte nicht geladen werden.</p>
  }

  const [introduction, ...parts] = content.split(/^### (.+)\r?$/m)
  const sections = [{ title: 'Erste Schritte', content: introduction }]
  for (let index = 0; index < parts.length; index += 2) {
    sections.push({ title: parts[index], content: parts[index + 1] })
  }

  return (
    <section className="help" aria-label="Benutzerhilfe">
      {sections.map((section) => (
        <details key={section.title}>
          <summary>{section.title}</summary>
          <div className="help-content">
            <Markdown>{section.content}</Markdown>
          </div>
        </details>
      ))}
    </section>
  )
}
