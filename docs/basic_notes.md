## Error Type
Console Error

## Error Message
(node:18463) Warning: SECURITY WARNING: The SSL modes 'prefer', 'require', and 'verify-ca' are treated as aliases for 'verify-full'.
In the next major version (pg-connection-string v3.0.0 and pg v9.0.0), these modes will adopt standard libpq semantics, which have weaker security guarantees.

To prepare for this change:
- If you want the current behavior, explicitly use 'sslmode=verify-full'
- If you want libpq compatibility now, use 'uselibpqcompat=true&sslmode=require'

See https://www.postgresql.org/docs/current/libpq-ssl.html for libpq SSL mode definitions.
(Use `node --trace-warnings ...` to show where the warning was created)


    at RootLayout (app/(frontend)/layout.tsx:57:9)

## Code Frame
  55 |           </>
  56 |         )}
> 57 |         <SiteHeader />
     |         ^
  58 |         {children}
  59 |         <SiteFooter />
  60 |       </body>

Next.js version: 16.5.1 (Turbopack)



most commonly used tags on the side like a filter bar.
remove the blue banner in the stories page as well.


other pages (not the resource page)
- working with a team to figure out where they want to draw users to
  - homepage: review the homepage (it is static currently)
    - rotating gallery of impact stats (gallery of new toolkits, new pages, etc.)
   - afidep.org website 
         - also wordpress but it isnt on devi

  - homepage is the most visited (no one clicks navigation really) 
     - thats why you need to dump things there 
     - afidep publishes something every week and also videos very new
     - need a lure towards the other pages for the nest site homepage 
     - yearly updated video (fresh vid for the homepage) end of January 
     - implement slideshow feature, blurb of latest article, video rotating

path.org scrolling long main page. better format but worse thing overall  
     