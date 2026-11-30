// computed style values read the same whichever Chrome the run happens to get

// Chrome 158 reports a computed flex-start / flex-end as flow-start / flow-end, the layout unchanged
export function flexKeyword(value) {
  if (value === 'flow-start') return 'flex-start'
  if (value === 'flow-end') return 'flex-end'
  return value
}
