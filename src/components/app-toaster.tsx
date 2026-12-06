import { useIsMobile } from '@/hooks/use-mobile'
import { useEffect, useState } from 'react'
import { Toaster } from 'sonner'

/**
 * True while a dialog or sheet is open. Radix marks the body with
 * data-scroll-locked for as long as one is.
 */
function useDialogOpen() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const read = () => setOpen(document.body.hasAttribute('data-scroll-locked'))
    const observer = new MutationObserver(read)
    observer.observe(document.body, { attributes: true, attributeFilter: ['data-scroll-locked'] })
    read()
    return () => observer.disconnect()
  }, [])

  return open
}

/**
 * Toasts sit at the top right, below the tallest header (90px), so they never
 * cover the menu button.
 *
 * On a phone with a dialog open (sign up, log in, the menu), the header is
 * behind the dialog and 96px down is the dialog's own title and close button.
 * So toasts go back to the top edge, into the space above the dialog.
 */
export function AppToaster() {
  const isMobile = useIsMobile()
  const dialogOpen = useDialogOpen()

  return (
    <Toaster
      position='top-right'
      offset={{ top: 96 }}
      mobileOffset={{ top: isMobile && dialogOpen ? 16 : 96 }}
      richColors
      closeButton
      duration={4000}
    />
  )
}
