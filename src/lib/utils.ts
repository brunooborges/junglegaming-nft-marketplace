import { createCn } from 'cn/config'

export const THEME_FONT_SIZES = ['display', 'heading', 'body-lg', 'body', 'caption', 'tiny']

export const cn = createCn({
  extend: { classGroups: { 'font-size': [{ text: THEME_FONT_SIZES }] } },
})
