// Public test photos only. Local, untracked fixture directory supplied by the tester.
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const expected = {
  no1:'f03ffdf79468c658eb0de0c63512502887cd32d2bb94dbd7d4d2d776483ff36f',
  no2:'35cb7780f5ba002509b74f25f1d5c418c0cc87d7b5873b85edb552e7d49fc91e',
  pointing_up:'ecf8ca2611d08fa25948a4fc10710af9120e88243a54da6356bacea17ff3e36e',
  thumb:'5d673c081ab13b8a1812269ff57047066f9c33c07db5f4178089e8cb3fdc0291',
  two:'4b5134daa4cb60465535239535f9f74c2842aba3aa5fd30bf04ef5678f93d87f',
  victory:'84cb8853e3df614e0cb5c93a25e3e2f38ea5e4f92fd428ee7d867ed3479d5764',
  yes1:'9be62cf56067cc80b24abc5472a290687df8afa115176393acab6ac8af9c0ba9',
  yes2:'2d0ff66ccec84fdedc72866b3317c576db14588b2d9419b5798938785f832f11'
}

export async function photos(dir, keys=Object.keys(expected)) {
  const images = {}
  for (const key of keys) {
    const data = await readFile(join(dir,key+'.jpg'))
    if (createHash('sha256').update(data).digest('hex')!==expected[key]) throw Error('Foto di prova non conforme: '+key)
    images[key] = 'data:image/jpeg;base64,'+data.toString('base64')
  }
  return images
}
