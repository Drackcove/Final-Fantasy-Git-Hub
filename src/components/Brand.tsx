function Brand({ light = false }: { light?: boolean }) {
  return (
  <a className={`brand${light ? ' brand--light' : ''}`} href="/" aria-label="Drackcove's Cyberdeck home">
      <span className="brand__mark" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span className="brand__name">
        Drackcove<span>'s</span>
        <small>CYBERDECK</small>
      </span>
    </a>
  );
};
export default Brand;
