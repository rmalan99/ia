export const es = {
  common: {
    header: {
      nav: {
        home: "Inicio",
        about: "Nosotros",
        contact: "Contacto",
      },
      languageSwitcher: {
        label: "Idioma",
        es: "Español",
        en: "Inglés",
      },
    },
    footer: {
      copyright: "",
      links: {},
    },
    messages: {
      loading: "Cargando…",
      error: {
        generic: "Algo salió mal.",
        notFound: "No encontrado.",
      },
      success: {
        saved: "Guardado.",
      },
    },
    alerts: {
      cookie: {
        title: "",
        body: "",
        accept: "Aceptar",
      },
    },
    seo: {
      siteName: "",
      defaultOgImage: "",
      twitterHandle: "",
      formatTitle: "{page} · {site}",
    },
  },
  pages: {
    home: {
      seo: {
        title: "",
        description: "",
        ogImage: "",
        noindex: false,
      },
      hero: {
        title: "",
        subtitle: "",
        ctaPrimary: "",
      },
      features: {
        title: "",
        items: [],
      },
      cta: {
        title: "",
        button: "",
      },
    },
    about: {
      seo: {
        title: "",
        description: "",
        ogImage: "",
        noindex: false,
      },
      hero: {
        title: "",
      },
      story: {
        title: "",
        body: "",
      },
    },
    contact: {
      seo: {
        title: "",
        description: "",
        ogImage: "",
        noindex: false,
      },
      form: {
        name: "",
        email: "",
        submit: "",
      },
      success: "",
    },
  },
} as const;

export type Dictionary = typeof es;
export type Locale = "es" | "en";