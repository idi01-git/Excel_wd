export default function EditorsShelfLoading() {
  return (
    <div
      aria-hidden="true"
      className="relative w-full h-screen overflow-hidden bg-[#f5efe2] dark:bg-[#1a130a]"
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 130% 130% at 50% 50%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.32) 100%)',
        }}
      />
    </div>
  );
}
