import SvgIcon, { type SvgIconProps } from '@mui/material/SvgIcon';
import './iconeDev.css';

// Símbolo da área DEV: a cabeça de ave de frente, simétrica em x=500 — topo arredondado, uma pena no canto e outra na
// lateral de cada lado, olhos bravos e os dois cortes do bico. Um caminho só: o contorno e os olhos como furos
// (evenodd). Usado no card da Home e no menu lateral, numa "telinha" CRT: fundo escuro com scanlines e vinheta, e só
// a ave brilha e oscila.
const VIEWBOX = '40 45 920 920';
const AVE =
  'M500 74L408 80L279 169L204 236L162 288L100 378L170 352L134 420L65 500L210 440L360 590L304 496L307 486L316 486L381 526L424 643L500 937L576 643L619 526L684 486L693 486L696 496L640 590L790 440L935 500L866 420L830 352L900 378L838 288L796 236L721 169L592 80ZM272 265L459 374L463 386L378 445L309 430L273 382L252 334L260 275ZM740 275L748 334L727 382L691 430L622 445L537 386L541 374L728 265Z';

/** Favicon da aba na rota /dev: a mesma ave em âmbar sobre o fundo escuro da telinha. */
export const FAVICON_DEV = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEWBOX}"><rect x="40" y="45" width="920" height="920" rx="150" fill="#080603"/><path fill="#ffb000" fill-rule="evenodd" d="${AVE}"/></svg>`,
)}`;

export default function IconeDev(props: SvgIconProps) {
  return (
    <span className="dev-crt-icone" aria-hidden="true">
      <SvgIcon viewBox={VIEWBOX} {...props}>
        <path fillRule="evenodd" d={AVE} />
      </SvgIcon>
    </span>
  );
}
