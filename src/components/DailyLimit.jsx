export default function DailyLimit({ reset, email, onPreview }) {
  const localTime = new Date(reset).toLocaleString(undefined, {
    weekday:'short', hour:'2-digit', minute:'2-digit', timeZoneName:'short'
  })
  return (
    <div role="status" className="h-full overflow-y-auto flex p-3">
      <div className="m-auto max-w-md text-left">
        <i aria-hidden="true" className="bi bi-clock text-3xl text-amber-300" />
        <h2 className="my-3 text-xl lg:text-2xl font-semibold">Today’s PDF limit has been reached</h2>
        <p className="text-gray-300">You can still edit your document and use Preview. PDF generation will be available again at{' '}
          <time className="text-white font-semibold" dateTime={new Date(reset).toISOString()}>{localTime}</time> (your local time).
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-4 text-sm">
          <button onClick={onPreview} className="bg-white text-gray-900 font-semibold rounded-md px-4 py-3">Back to Preview</button>
          {email && <a className="underline underline-offset-4" href={'mailto:' + email + '?subject=PrintCSS%20daily%20limit'}>Email Andreas</a>}
        </div>
      </div>
    </div>
  )
}
