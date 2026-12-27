import { expect, it } from 'vitest'
import { adUygun, girisBilgisi } from '../../src/veri/kullaniciAdi'

it('kullanıcı adı: yazım farkı aynı hesaba girer, başka ad başka hesaptır', async () => {
  const a = await girisBilgisi('Işık 1234')
  for (const x of ['ISIK1234', ' ışık1234 ', 'isik.1234']) expect(await girisBilgisi(x)).toEqual(a)
  expect((await girisBilgisi('isik1235')).email).not.toBe(a.email)
  expect(a.email).toMatch(/^[0-9a-f]{32}@ymm\.invalid$/)
  expect(a.password).toHaveLength(64)
  expect(['isik', 'isikisik', '123456', 'ab 12', 'isik12'].map(adUygun)).toEqual([false, false, false, false, true])
})
