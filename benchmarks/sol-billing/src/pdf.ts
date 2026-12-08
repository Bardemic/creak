import { jsPDF } from 'jspdf'
import { dateLabel, invoiceTotals, money, type Invoice } from './data'

export function createInvoicePdf(invoice: Invoice) {
  const doc = new jsPDF()
  const { subtotal, base, extra, tax } = invoiceTotals(invoice)
  doc.setFontSize(24)
  doc.text('Ledgerline', 20, 25)
  doc.setFontSize(15)
  doc.text(invoice.id, 20, 42)
  doc.setFontSize(11)
  doc.text(`Due ${dateLabel(invoice.due)}  |  ${invoice.status}`, 20, 52)

  const canvas = document.createElement('canvas')
  canvas.width = 1450
  canvas.height = 60
  const context = canvas.getContext('2d')!
  context.font = '28px sans-serif'
  context.fillStyle = '#1b2237'
  context.fillText(invoice.company, 0, 40, canvas.width)
  doc.addImage(canvas, 'PNG', 20, 63, 170, 7)
  doc.text(invoice.email, 20, 77, { maxWidth: 170 })

  const rows = [
    [`Subscription access (${invoice.seats} seats)`, money(base)],
    ['Support and billing services', money(extra)],
    ['Subtotal', money(subtotal)],
    ['Sales tax (8%)', money(tax)],
    ['Invoice total', money(invoice.amount)],
  ]
  let y = 97
  for (const [label, amount] of rows) {
    doc.text(label, 20, y)
    doc.text(amount, 190, y, { align: 'right' })
    doc.setDrawColor('#dfe3eb')
    doc.line(20, y + 4, 190, y + 4)
    y += 11
  }
  return doc.output('blob')
}
