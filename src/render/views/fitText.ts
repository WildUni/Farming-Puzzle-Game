// Text as big as its space allows, so it stays readable on a phone, where the canvas shows at
// about half size.

// The largest size from `max` down to `min` that `fits` accepts, or `min` when none does. `fits`
// is given each size to try, and usually sets it on the text and measures the result.
function largestFont(max: number, min: number, fits: (size: number) => boolean): number {
    for (let size = max; size > min; size--) if (fits(size)) return size
    fits(min)
    return min
}

export { largestFont }
