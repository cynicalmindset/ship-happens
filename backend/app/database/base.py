from sqlalchemy.orm import DeclarativeBase

class Base(DeclarativeBase):
    pass


# parent class for all our models , models can be inehertied like clas Order(base)