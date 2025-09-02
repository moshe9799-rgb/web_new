import React from 'react'
import { Button } from '../ui/primitives'

export function LoadMoreButton({onClick, disabled}){
  if (!onClick) return null
  return <div className='flex justify-center py-4'><Button variant='outline' onClick={onClick} disabled={disabled}>Load More</Button></div>
}
