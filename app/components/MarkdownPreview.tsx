interface Props {
  html: string
  className?: string
}

function MarkdownPreview({ html, className = '' }: Props) {
  return (
    <div
      className={`prose-content ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

export default MarkdownPreview
